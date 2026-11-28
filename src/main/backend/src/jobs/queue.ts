import {requireSources} from '../services/agents/FactExtractorAgent';
import {withJob,activity} from '../services/activity';
import {voicedReview,requirePassingCut,PreservedCutNeedsReview,CutNeedsAttention} from '../services/roughCut';
import {fingerprint} from '../services/artifacts';
import {stepKey,requireDependencies,hasRuntimeRecovery,stageInstructionKey} from '../services/pipelineInputs';
import {existsSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {db,rows,Problem,transaction} from '../config/db';
import {detail,progress,saveVersion,checkpoint,logEvent} from '../models/studio';
import {creativeStage,inspectVisual,repairScenes} from '../services/agents';
import {post} from '../services/post';
import {video} from '../services/video';
import {editTimeline} from '../services/chatEdit';
import {exportVersion,rendererReady,SceneRenderError} from '../services/render';
import {validate} from '../services/validate';
import {assetsIn,removeUnused} from '../services/retention';
import {getEcosystemConfig} from '../services/integrations';
import {visualReviewVersion,type Version} from '../../../../shared/types';

const stages:Record<string,[string,number]>={evidence:['Đọc và xác nhận tư liệu',8],creative:['Viết nội dung và đạo diễn hình ảnh',30],qa:['Kiểm tra dữ kiện trước khi dựng',52],art:['Dựng từng cảnh Remotion',56],edit:['Chỉnh sửa theo yêu cầu',30],media:['Tạo giọng, nhạc và SFX',65],visual:['Xem khung hình thực tế',78],render:['Xuất video Remotion',92]};
export async function runStep(id:string,stage:string,expectedRun?:string,signal?:AbortSignal){return withJob(id,expectedRun,()=>executeStep(id,stage,expectedRun,signal),signal);}
async function executeStep(id:string,stage:string,expectedRun?:string,signal?:AbortSignal){
 if(!(stage in stages))throw new Problem(404,'Không có công đoạn');
 const cx=await db.getConnection();const lock='studio-job-'+id;
 const [locked]=await rows<{ok:number}>('SELECT GET_LOCK(?,1) ok',[lock],cx);if(!locked.ok){cx.release();throw new Problem(409,'Công đoạn đang chạy.');}
 let admitted=false,admittedRun:string|undefined;
 const heartbeat=setInterval(()=>{if(admittedRun)void db.query("UPDATE jobs SET state=JSON_SET(COALESCE(state,JSON_OBJECT()),'$.heartbeat',?) WHERE draft_id=? AND JSON_UNQUOTE(JSON_EXTRACT(state,'$.run'))=?",[Date.now(),id,admittedRun]).catch(()=>{});},15000);
 try{
  let d=await detail(id);if(expectedRun&&d.state.run!==expectedRun)throw new Problem(409,'Yêu cầu thuộc lượt chạy cũ');if(d.published)throw new Problem(409,'Video đã đăng');
  if(stage!=='evidence')requireSources(d.sources);
  if(d.status==='done'&&d.output)return {draftId:id,stage,cached:true};
  signal?.throwIfAborted();admitted=true;admittedRun=d.state.run;
  await db.query("UPDATE jobs SET state=JSON_SET(state,'$.heartbeat',?) WHERE draft_id=? AND state->>'$.run'=?",[Date.now(),id,admittedRun]);
  // Once a voiced cut enters repair, retry resumes at review. Replaying the
  // authoring/media prefix would replace the retained cut before its reserved
  // round can be revalidated. This does not certify upstream QA as current.
  if(['evidence','creative','qa','art','media'].includes(stage)&&await hasRuntimeRecovery(d))
   return {draftId:id,stage,cached:true,recovery:true,reason:'runtime-repair-retains-assembled-candidate'};
  if(['evidence','creative','qa','art','media','edit'].includes(stage)&&d.sources.every(s=>s.kind==='text'||(!s.error&&s.extracted?.trim()))&&d.state.timeline&&d.state.currentcut?.file&&d.state.repairs?.rounds?.some((r:any)=>r.kind==='rough')){
   if(d.state.request&&d.output?.id!==d.state.request.expectedRevision)throw new Problem(409,'Requested edit revision changed before recovery');
   return {draftId:id,stage,cached:true,recovery:true,reason:'retained-cut-awaiting-review'};
  }
  if(stage==='render'&&d.format==='video')await requirePassingCut(d);
  await requireDependencies(d,stage);
  const stamp=await stepKey(d,stage),instructionKey=await stageInstructionKey(stage);
  if(d.state[stage]&&d.state.stepkeys?.[stage]===stamp){
   if(stage!=='visual'||d.format!=='video'){await logEvent(id,'Dùng lại',stages[stage][0]+' · Đầu vào và mã xử lý còn khớp checkpoint');return {draftId:id,stage,cached:true};}
   try{await requirePassingCut(d);return {draftId:id,stage,cached:true};}
   catch(error){if(!(error instanceof Problem)||error.status!==409)throw error;}
  }
  if(d.state.preservedart){
   const actual=fingerprint(d.plan?.scenes.map(s=>[s.sceneId,s.tsx]));
   if(d.state.preservedart!==actual||['evidence','creative','qa','art'].includes(stage))throw new Problem(409,'Đầu vào bản nháp đã thay đổi. Đã dừng để giữ nguyên các cảnh đã dựng.');
  }
  if(d.state[stage]){await logEvent(id,'Chạy lại',stages[stage][0]+' · Đầu vào, tài nguyên hoặc phiên bản xử lý đã thay đổi');await db.query('UPDATE jobs SET state=JSON_REMOVE(state,?) WHERE draft_id=?',['$.'+stage,id]);d=await detail(id);}
  if(stage==='render'&&d.status==='done'&&d.export_path&&existsSync(d.export_path))return {draftId:id,stage,cached:true};
  await db.query("UPDATE jobs SET status='running',error=NULL WHERE draft_id=?",[id]);await progress(id,...stages[stage]);await logEvent(id,'n8n',stages[stage][0]);
  if(['evidence','creative','qa','art'].includes(stage)){if(stage==='evidence')await checkpoint(id,'rendererready',await rendererReady());await creativeStage(id,stage);}
  else if(stage==='edit'){
   const request=d.state.request;if(!request)throw Error('Thiếu yêu cầu chỉnh sửa');if(d.output?.id!==request.expectedRevision)throw new Problem(409,'Bản dựng đã thay đổi trước khi chỉnh sửa');
   const edited=await editTimeline(d,validate(request.timeline,d),request.caption,request.instruction,request.selectedScene);
   await checkpoint(id,'timeline',edited.timeline);await checkpoint(id,'caption',edited.caption);await checkpoint(id,'edit',edited.summary);
   await logEvent(id,'Chỉnh sửa',edited.summary);
   if(isDeepStrictEqual(edited.timeline,d.output?.timeline)&&d.state.request.visualreview?.pass&&d.state.request.visualreview.version===visualReviewVersion){await checkpoint(id,'visual',true);await checkpoint(id,'visualreview',{...d.state.request.visualreview,reused:true});}
  }else if(stage==='media'){
   if(!d.plan)throw Error('Chưa có kịch bản đã kiểm tra');
   const images=d.sources.filter(x=>!x.error&&!!x.media&&x.kind!=='text');
   const t=d.format==='post'?await post(d.brand,d.channel,d.template,d.plan,images):await video(d.brand,d.channel,d.template,d.plan,images,n=>progress(id,'Tạo giọng và phối âm · cảnh '+n+'/'+d.plan!.scenes.length,65+Math.round(10*n/d.plan!.scenes.length)),d.channelProfile);
   await checkpoint(id,'timeline',validate(t,d));await checkpoint(id,'media',true);
  }else if(stage==='visual'){
   if(d.format==='video')await voicedReview(id);else for(let round=0;round<3;round++){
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
   if(d.format==='video')await requirePassingCut(d);
   const provisional:Version={id:0,number:0,caption,timeline,approved:0,created:new Date().toISOString()};const file=await activity('Đang render video hoàn chỉnh',94,()=>exportVersion(provisional));
   if(d.format==='video')await requirePassingCut(await detail(id));
   await transaction(async cx=>{
    const [head]=await rows<{output:Version|null}>('SELECT output FROM drafts WHERE id=? FOR UPDATE',[id],cx);
    const [job]=await rows<{run:string}>("SELECT JSON_UNQUOTE(JSON_EXTRACT(state,'$.run')) run FROM jobs WHERE draft_id=? FOR UPDATE",[id],cx);if(job.run!==admittedRun)throw new Problem(409,'Stale export result belongs to an earlier run');
    if((head.output?.id??null)!==(d.output?.id??null))throw new Problem(409,'Bản dựng đã thay đổi');
    const output:Version={...provisional,id:Math.max(Date.now(),(head.output?.id||0)+1),number:(head.output?.number||0)+1};
    await cx.query('UPDATE drafts SET output=?,export_path=? WHERE id=?',[JSON.stringify(output),file,id]);
    await cx.query("UPDATE jobs SET status='done',stage='Sẵn sàng xem và chỉnh sửa',progress=100,error=NULL,state=JSON_SET(state,'$.render',true,'$.stopreason','ready') WHERE draft_id=?",[id]);
   });
   await removeUnused([...assetsIn(d.output?.timeline),...(d.export_path?[d.export_path]:[])]);
  }
  signal?.throwIfAborted();
  if(instructionKey!==await stageInstructionKey(stage))throw new Problem(409,'Hướng dẫn công đoạn đã đổi trong lúc xử lý. Kết quả chưa được dùng; thử lại để xét đúng hướng dẫn mới.');
  const completed=await detail(id);if(completed.state.run!==admittedRun)throw new Problem(409,'Stale stage result belongs to an earlier run');await checkpoint(id,'stepkeys',{...completed.state.stepkeys,[stage]:await stepKey(completed,stage)});
  return {draftId:id,stage,cached:false};
 }catch(e){if(admitted&&signal?.aborted){await recoverJob(id,admittedRun!);throw e;}if(admitted)await db.query("UPDATE jobs SET status='failed',stage=?,error=? WHERE draft_id=? AND JSON_UNQUOTE(JSON_EXTRACT(state,'$.run'))=?",[e instanceof CutNeedsAttention?CutNeedsAttention.stage:e instanceof PreservedCutNeedsReview?PreservedCutNeedsReview.stage:'Lỗi ở '+stages[stage][0],(e as Error).message,id,admittedRun]);throw e;}
 finally{clearInterval(heartbeat);await cx.query('SELECT RELEASE_LOCK(?)',[lock]);cx.release();}
}
let busy=false;
export async function tick(){
 if(busy)return;busy=true;
 try{
  const [j]=await rows<{draft_id:string;state:Record<string,any>}>('SELECT draft_id,state FROM jobs WHERE status=\'queued\' ORDER BY draft_id LIMIT 1');if(!j)return;
  const [r]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs SET status='running',stage='Đang gửi tới n8n',error=NULL WHERE draft_id=? AND status='queued'",[j.draft_id]);if(!r.affectedRows)return;
  const dispatched=Date.now();await checkpoint(j.draft_id,'dispatched',dispatched);
  const runId=j.state?.run||crypto.randomUUID();if(!j.state?.run)await checkpoint(j.draft_id,'run',runId);
  try{const config=await getEcosystemConfig();const res=await fetch(config.n8nUrl.replace(/\/$/,'')+'/webhook/studio-generate',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':process.env.N8N_STUDIO_TOKEN||''},body:JSON.stringify({draftId:j.draft_id,runId,kind:j.state?.request?'edit':'generate'}),signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('n8n HTTP '+res.status+': '+(await res.text()).slice(0,200));}
  catch(e){await recoverJob(j.draft_id,runId,dispatched,(e as Error).message);}
 }catch(e){console.error((e as Error).message);}finally{busy=false;}
}
export async function recoverJob(id:string,run:string,unstartedBefore?:number,reason='Kết nối điều phối bị gián đoạn'){
 return transaction(async connection=>{
  const [job]=await rows<{status:string;run:string;recoveries:number;heartbeat:number}>(
   `SELECT status,state->>'$.run' run,
    COALESCE(CAST(state->>'$.dispatchrecoveries' AS UNSIGNED),0) recoveries,
    COALESCE(CAST(state->>'$.heartbeat' AS UNSIGNED),0) heartbeat
    FROM jobs WHERE draft_id=? FOR UPDATE`,[id],connection);
  if(!job||job.status!=='running'||job.run!==run)return false;
  if(unstartedBefore!==undefined&&job.heartbeat>=unstartedBefore)return false;
  // MySQL may return CAST(... AS UNSIGNED) as a string. Increment numerically
  // so the persisted recovery budget is 1, 2, ... rather than "01", "011".
  const recoveries=Number(job.recoveries),retry=recoveries<1;
  await connection.query(
   `UPDATE jobs SET status=?,stage=?,error=?,
    state=JSON_SET(state,'$.dispatchrecoveries',?,'$.dispatcherror',?) WHERE draft_id=?`,
   [retry?'queued':'failed',retry?'Khôi phục kết nối điều phối':'Mất kết nối điều phối',
    retry?null:'Kết nối điều phối tiếp tục gián đoạn sau lần khôi phục. Checkpoint được giữ; thử lại khi kết nối sẵn sàng.',
    recoveries+1,reason,id]);
  return true;
 });
}
export async function recoverStalledJobs(){
 const cutoff=Date.now()-120000;
 const stalled=await rows<{draft_id:string;run:string}>(
  "SELECT draft_id,state->>'$.run' run FROM jobs WHERE status='running' AND JSON_EXTRACT(state,'$.dispatched') IS NOT NULL AND GREATEST(COALESCE(CAST(state->>'$.dispatched' AS UNSIGNED),0),COALESCE(CAST(state->>'$.heartbeat' AS UNSIGNED),0))<? AND IS_FREE_LOCK(CONCAT('studio-job-',draft_id))=1",[cutoff]);
 for(const job of stalled){
  // Recheck after acquiring the same ownership lock used by actual steps.
  const connection=await db.getConnection(),name='studio-job-'+job.draft_id;
  try{
   const [lock]=await rows<{ok:number}>('SELECT GET_LOCK(?,0) ok',[name],connection);if(!lock.ok)continue;
   const [current]=await rows<{status:string;run:string;last:number}>("SELECT status,state->>'$.run' run,GREATEST(COALESCE(CAST(state->>'$.dispatched' AS UNSIGNED),0),COALESCE(CAST(state->>'$.heartbeat' AS UNSIGNED),0)) last FROM jobs WHERE draft_id=?",[job.draft_id],connection);
   if(current?.status==='running'&&current.run===job.run&&current.last<cutoff)await recoverJob(job.draft_id,job.run);
  }finally{await connection.query('SELECT RELEASE_LOCK(?)',[name]);connection.release();}
 }
}
export async function startWorker(){
 await recoverStalledJobs();
 setInterval(()=>void tick(),1000);
 setInterval(()=>void recoverStalledJobs().catch(console.error),30000);
}
