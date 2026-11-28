import {existsSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {db,rows,Problem} from '../config/db';
import {detail,progress,saveVersion,checkpoint,logEvent} from '../models/studio';
import {creativeStage,inspectVisual,repairScenes} from '../services/agents';
import {post} from '../services/post';
import {video} from '../services/video';
import {editTimeline} from '../services/chatEdit';
import {exportVersion,SceneRenderError} from '../services/render';
import {validate} from '../services/validate';
import {assetsIn,removeUnused} from '../services/retention';
import {getEcosystemConfig} from '../services/integrations';
import {visualReviewVersion,type Version} from '../../../../shared/types';

const stages:Record<string,[string,number]>={evidence:['Đọc và xác nhận tư liệu',8],creative:['Viết nội dung và đạo diễn hình ảnh',30],qa:['Kiểm tra dữ kiện trước khi dựng',52],art:['Dựng từng cảnh Remotion',56],edit:['Chỉnh sửa theo yêu cầu',30],media:['Tạo giọng, nhạc và SFX',65],visual:['Xem khung hình thực tế',78],render:['Xuất video Remotion',92]};
export async function runStep(id:string,stage:string,expectedRun?:string){
 if(!(stage in stages))throw new Problem(404,'Không có công đoạn');
 const cx=await db.getConnection();const lock='studio-job-'+id;
 const [locked]=await rows<{ok:number}>('SELECT GET_LOCK(?,1) ok',[lock],cx);if(!locked.ok){cx.release();throw new Problem(409,'Công đoạn đang chạy.');}
 const heartbeat=setInterval(()=>void db.query("UPDATE jobs SET state=JSON_SET(COALESCE(state,JSON_OBJECT()),'$.heartbeat',?) WHERE draft_id=?",[Date.now(),id]).catch(()=>{}),15000);
 let admitted=false;
 try{
  let d=await detail(id);if(expectedRun&&d.state.run!==expectedRun)throw new Problem(409,'Yêu cầu thuộc lượt chạy cũ');if(d.published)throw new Problem(409,'Video đã đăng');
  if(d.status==='done'&&d.output)return {draftId:id,stage,cached:true};
  admitted=true;
  if(d.state[stage])return {draftId:id,stage,cached:true};
  if(stage==='render'&&d.status==='done'&&d.export_path&&existsSync(d.export_path))return {draftId:id,stage,cached:true};
  await db.query("UPDATE jobs SET status='running',error=NULL WHERE draft_id=?",[id]);await progress(id,...stages[stage]);await logEvent(id,'n8n',stages[stage][0]);
  if(['evidence','creative','qa','art'].includes(stage))await creativeStage(id,stage);
  else if(stage==='edit'){
   const request=d.state.request;if(!request)throw Error('Thiếu yêu cầu chỉnh sửa');if(d.output?.id!==request.expectedRevision)throw new Problem(409,'Bản dựng đã thay đổi trước khi chỉnh sửa');
   const edited=await editTimeline(d,validate(request.timeline,d),request.caption,request.instruction,request.selectedScene);
   await checkpoint(id,'timeline',edited.timeline);await checkpoint(id,'caption',edited.caption);await checkpoint(id,'edit',edited.summary);
   await logEvent(id,'Chỉnh sửa',edited.summary);
   if(isDeepStrictEqual(edited.timeline,d.output?.timeline)&&d.state.request.visualreview?.pass&&d.state.request.visualreview.version===visualReviewVersion){await checkpoint(id,'visual',true);await checkpoint(id,'visualreview',{...d.state.request.visualreview,reused:true});}
  }else if(stage==='media'){
   if(!d.plan)throw Error('Chưa có kịch bản đã kiểm tra');
   const images=d.sources.filter(x=>!x.error&&!!x.media&&x.kind!=='pdf');
   const t=d.format==='post'?await post(d.brand,d.channel,d.template,d.plan,images):await video(d.brand,d.channel,d.template,d.plan,images,n=>progress(id,'Tạo giọng và phối âm · cảnh '+n+'/'+d.plan!.scenes.length,65+Math.round(10*n/d.plan!.scenes.length)));
   await checkpoint(id,'timeline',validate(t,d));await checkpoint(id,'media',true);
  }else if(stage==='visual'){
   for(let round=0;round<3;round++){
    d=await detail(id);let visual;
    try{visual=await inspectVisual(d.state.timeline,{request:d.state.request?.instruction,caption:d.state.caption||d.plan?.caption,facts:d.plan?.facts||[],expectedScreenText:d.plan?.scenes.map(s=>s.screenText),sources:d.sources.map(s=>({id:s.id,text:s.extracted}))});}
    catch(e){if(round===2||!(e instanceof SceneRenderError))throw e;const reason=e.message;await logEvent(id,'Remotion',reason);const fixed=await editTimeline(d,d.state.timeline,d.state.caption||d.plan?.caption||'','Sửa lỗi render thực tế, chỉ thay cảnh gây lỗi: '+reason);await checkpoint(id,'timeline',fixed.timeline);continue;}
    await checkpoint(id,'visualreview',visual);const blocking=visual.issues.filter(i=>i.blocking);
    if(visual.pass&&blocking.length===0){await checkpoint(id,'visual',true);break;}
    if(round===2)throw Error('Khung hình còn lỗi: '+blocking.map(i=>i.reason).join(' · '));
    await logEvent(id,'Tự kiểm tra hình ảnh',blocking.map(i=>'Cảnh '+i.scene+': '+i.reason).join(' · '));
    const fixed=await editTimeline(d,d.state.timeline,d.state.caption||d.plan?.caption||'','Sửa đúng các lỗi thấy trong ảnh: '+JSON.stringify(blocking));await checkpoint(id,'timeline',fixed.timeline);
   }
  }else if(stage==='render'){
   const timeline=validate(d.state.timeline,d);const caption=d.state.caption??d.plan?.caption??d.output?.caption??'';
   const provisional:Version={id:0,number:0,caption,timeline,approved:0,created:new Date().toISOString()};const file=await exportVersion(provisional);
   await saveVersion(id,d.output?.id??null,caption,timeline,false,d.output?.id??null);
   await db.query("UPDATE drafts SET export_path=? WHERE id=?",[file,id]);
   await db.query("UPDATE jobs SET status='done',stage='Sẵn sàng xem và chỉnh sửa',progress=100,error=NULL,state=JSON_OBJECT('render',true,'run',?,'visualreview',CAST(? AS JSON)) WHERE draft_id=?",[d.state.run||'',JSON.stringify(d.state.visualreview||{}),id]);
   await removeUnused([...assetsIn(d.output?.timeline),...(d.export_path?[d.export_path]:[])]);
  }
  return {draftId:id,stage,cached:false};
 }catch(e){if(admitted)await db.query("UPDATE jobs SET status='failed',stage=?,error=? WHERE draft_id=?",['Lỗi ở '+stages[stage][0],(e as Error).message,id]);throw e;}
 finally{clearInterval(heartbeat);await cx.query('SELECT RELEASE_LOCK(?)',[lock]);cx.release();}
}
let busy=false;
export async function tick(){
 if(busy)return;busy=true;
 try{
  const [j]=await rows<{draft_id:string;state:Record<string,any>}>('SELECT draft_id,state FROM jobs WHERE status=\'queued\' ORDER BY draft_id LIMIT 1');if(!j)return;
  const [r]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs SET status='running',stage='Đang gửi tới n8n',error=NULL WHERE draft_id=? AND status='queued'",[j.draft_id]);if(!r.affectedRows)return;
  await checkpoint(j.draft_id,'dispatched',Date.now());
  const runId=j.state?.run||crypto.randomUUID();if(!j.state?.run)await checkpoint(j.draft_id,'run',runId);
  try{const config=await getEcosystemConfig();const res=await fetch(config.n8nUrl.replace(/\/$/,'')+'/webhook/studio-generate',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':process.env.N8N_STUDIO_TOKEN||''},body:JSON.stringify({draftId:j.draft_id,runId,kind:j.state?.request?'edit':'generate'}),signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('n8n HTTP '+res.status+': '+(await res.text()).slice(0,200));}
  catch(e){await db.query("UPDATE jobs SET status='failed',stage='Không khởi chạy được n8n',error=? WHERE draft_id=?",[(e as Error).message,j.draft_id]);}
 }catch(e){console.error((e as Error).message);}finally{busy=false;}
}
export async function startWorker(){
 await db.query("UPDATE jobs SET status='queued',stage='Khôi phục từ checkpoint' WHERE status='running'");
 setInterval(()=>void tick(),1000);
 setInterval(()=>void db.query("UPDATE jobs SET status='failed',stage='Mất kết nối điều phối',error='n8n không bắt đầu hoặc mất heartbeat; thử lại để tiếp tục từ checkpoint.' WHERE status='running' AND CAST(JSON_UNQUOTE(JSON_EXTRACT(state,'$.dispatched')) AS UNSIGNED)<? AND (JSON_EXTRACT(state,'$.heartbeat') IS NULL OR CAST(JSON_UNQUOTE(JSON_EXTRACT(state,'$.heartbeat')) AS UNSIGNED)<?)",[Date.now()-120000,Date.now()-120000]).catch(console.error),30000);
}
