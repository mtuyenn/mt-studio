import {z} from 'zod';
import {db} from '../../config/db';
import {detail,checkpoint,logEvent,progress} from '../../models/studio';
import {ingest} from '../ingest';
import {FactExtractorAgent} from './FactExtractorAgent';
import {CopywriterAgent} from './CopywriterAgent';
import {CreativeDirectorAgent,sceneInstructions,directionScene,paintScene} from './StoryboardAgent';
import {QACriticAgent} from './QACriticAgent';
import {ask,model} from './cli';
import {compileScene} from '../sceneCode';
import {motionDirection} from './motionDirection';
import {contactSheet} from '../render';
import {rm} from 'node:fs/promises';
import {visualReviewVersion,type Detail,type Plan,type TimelineState} from '../../../../../shared/types';

export function briefFor(d:Detail){return {topic:d.topic,skill:d.skill?.instructions||'',channel:d.channel,format:d.format,artDirection:d.plan?.artDirection||d.state.story?.artDirection,settings:d.skill?.settings||{},evidence:d.state.evidence,images:d.sources.filter(s=>!s.error&&s.media&&s.kind!=='pdf').map(s=>({id:s.id,boxes:s.analysis?.boxes||[]})),request:d.sources.filter(s=>s.kind==='text').map(s=>s.extracted)};}
export async function repairScenes(d:Detail,issues:{scene?:number;reason:string}[]){
 const current=d.state.story;
 const fixed=await ask(z.object({edits:z.array(z.object({index:z.number().int().nonnegative(),scene:directionScene}))}),'Chỉ sửa nội dung/định hướng của các cảnh có vấn đề được chỉ ra. index là chỉ số từ 0. Không trả cảnh không đổi. Chưa viết mã; giữ tự do sáng tạo, chỉ sửa đúng lỗi dữ kiện/yêu cầu.',{brief:briefFor(d),copy:d.state.copy,scenes:current.scenes,issues});
 const result=structuredClone(current);
 for(const edit of fixed.edits){if(!result.scenes[edit.index])throw Error('AI trả ID cảnh không tồn tại');result.scenes[edit.index]=edit.scene;}
 if(!fixed.edits.length)throw Error('AI không trả cảnh sửa cho lỗi đã phát hiện');await checkpoint(d.id,'story',result);return result;
}
export async function creativeStage(id:string,stage:string){
 let d=await detail(id);const brief=briefFor(d);const cached=d.state[stage];if(cached&&stage!=='creative')return cached;
 if(stage==='evidence'){
  const sources=[];for(const s of d.sources)sources.push(s.analysis?.vision&&!s.error?s:await ingest(s));
  const result=await FactExtractorAgent(sources,msg=>logEvent(id,'Nguồn',msg));await checkpoint(id,stage,result);return result;
 }
 if(stage==='creative'){
  const result=cached||await CreativeDirectorAgent(brief);if(!cached)await checkpoint(id,'creative',result);
  const {copy,...story}=result;if(!d.state.copy)await checkpoint(id,'copy',copy);if(!d.state.story)await checkpoint(id,'story',story);return result;
 }
 if(stage==='qa'){
  for(let round=0;round<3;round++){
   d=await detail(id);const story=d.state.story;const localIssues=[];
   for(const [i,s] of story.scenes.entries())if(s.tsx)try{await compileScene(s.tsx);}catch(e){localIssues.push({agent:'StoryboardAgent' as const,scene:i+1,reason:'Cảnh '+(i+1)+': '+(e as Error).message});}
   const qa=localIssues.length?{pass:false,issues:localIssues}:await QACriticAgent(briefFor(d),d.state.copy,story);
   await checkpoint(id,'review',qa);
   if(qa.pass&&qa.issues.length===0){
    const copy=d.state.copy;const p:Plan={engine:'agy · '+model,warning:d.state.evidence.omitted.join(' · '),angle:copy.angle,title:copy.title,keywords:copy.keywords,captions:copy.captions,caption:copy.captions[d.channel],price:copy.price,cta:copy.cta,facts:d.state.evidence.facts,...story};
    await db.query('UPDATE jobs SET plan=? WHERE draft_id=?',[JSON.stringify(p),id]);await checkpoint(id,stage,true);return true;
   }
   await logEvent(id,'Kiểm tra nội dung',qa.issues.map(i=>i.reason).join(' · '));if(round===2)throw Error('Nội dung còn lỗi cần xử lý: '+qa.issues.map(i=>i.reason).join(' · '));
   const copyIssues=qa.issues.filter(i=>i.agent==='CopywriterAgent');if(copyIssues.length)await checkpoint(id,'copy',await CopywriterAgent(briefFor(d),copyIssues.map(i=>i.reason)));
   const sceneIssues=qa.issues.filter(i=>i.agent==='StoryboardAgent');if(sceneIssues.length)await repairScenes(await detail(id),sceneIssues);
  }
 }
 if(stage==='art'){
  if(!d.plan)throw Error('Chưa có nội dung được kiểm tra');
  const scenes=d.plan.scenes;
  let next=0,completed=0,failure:unknown;
  const worker=async()=>{while(next<scenes.length&&!failure){const i=next++;const key='scene'+i;const cached=d.state[key];
   try{
   const tsx=cached?.tsx||scenes[i].tsx||(await paintScene(briefFor(d),scenes[i],i,scenes.map(s=>({line:s.line,brief:s.visualBrief})))).tsx;
   await checkpoint(id,key,{tsx});scenes[i].tsx=tsx;
   try{await compileScene(tsx);}catch(e){const fixed=await ask(z.object({tsx:z.string()}),sceneInstructions+'\nSửa đúng lỗi biên dịch này, giữ nguyên thiết kế và nội dung.',{tsx,error:(e as Error).message});await compileScene(fixed.tsx);scenes[i].tsx=fixed.tsx;await checkpoint(id,key,fixed);}
   completed++;await logEvent(id,'Remotion','Đã dựng cảnh '+(i+1)+'/'+scenes.length);await progress(id,'Dựng đồ họa Remotion · '+completed+'/'+scenes.length,56+Math.round(8*completed/scenes.length));
   }catch(e){failure=e;throw e;}
  }};
  const concurrency=Number(process.env.AGY_SCENE_CONCURRENCY||3);if(!Number.isInteger(concurrency)||concurrency<1||concurrency>6)throw Error('AGY_SCENE_CONCURRENCY cần nằm trong khoảng 1–6');
  await Promise.allSettled(Array.from({length:Math.min(concurrency,scenes.length)},()=>worker()));if(failure)throw failure;await db.query('UPDATE jobs SET plan=? WHERE draft_id=?',[JSON.stringify(d.plan),id]);await checkpoint(id,'art',true);return true;
 }
 throw Error('Không có công đoạn '+stage);
}
const sceneScore=z.object({scene:z.number().int().positive(),readability:z.number().min(0).max(10),composition:z.number().min(0).max(10),motion:z.number().min(0).max(10),coherence:z.number().min(0).max(10),reason:z.string().min(1)});
const visualResult=z.object({pass:z.boolean(),scores:z.array(sceneScore).min(1),issues:z.array(z.object({scene:z.number().int().positive(),reason:z.string(),blocking:z.boolean()}))});
export async function inspectVisual(timeline:TimelineState,context:unknown){
 const {sheet,dir}=await contactSheet(timeline);
 try{
  const review=await ask(visualResult,'Mở và quan sát trực tiếp contact sheet: mỗi khung là một ảnh video THỰC TẾ ở chiều rộng điện thoại 360px. Nhãn ghi cảnh và thời điểm; hai khung cho mỗi cảnh. Chấm riêng từng cảnh 0–10 về khả năng đọc thông điệp chính (readability), phân cấp/bố cục và điểm nhìn (composition), hình ảnh phát triển theo nhịp (motion), thống nhất hệ hình nhưng không lặp máy móc (coherence). Với ảnh post tĩnh, motion=10. 5 là tạm chạy được; 7 là đủ tốt để giao; 9 là xuất sắc. Không cho 8 chỉ vì không lỗi render. Cảnh nền mờ rộng với chữ quan trọng li ti, mọi thứ đứng yên không chủ đích, lặp lại hình/nhịp mà không phát triển ý là chưa đạt, dù đúng kỹ thuật. Sai dấu/chính tả do dựng ở thông điệp phải sửa, không hạ thành lỗi nhẹ; tôn trọng cách viết tên riêng từ nguồn. Chữ trang trí nhỏ hoặc khoảng trống có chủ đích không tự động là lỗi. Đối chiếu dữ kiện thương mại với nguồn và yêu cầu. Không ép màu, thể loại, số cảnh, số từ, hook hoặc CTA. reason phải nêu bằng chứng nhìn được tại cảnh/thời điểm. Mỗi cảnh dưới 7 phải nêu cách cải thiện đúng cảnh đó. Không tuyên bố đã xem toàn bộ chuyển động hoặc nghe âm thanh từ ảnh.',{format:timeline.format,context},sheet);
  const scores=review.scores;const missing=timeline.tracks.visual.map((_,i)=>i+1).filter(i=>!scores.some(s=>s.scene===i));if(missing.length)throw Error('Visual reviewer chưa xem đủ cảnh: '+missing.join(', '));
  const issues=[...review.issues];for(const score of scores)if(Math.min(score.readability,score.composition,score.motion,score.coherence)<7&&!issues.some(i=>i.scene===score.scene&&i.blocking))issues.push({scene:score.scene,blocking:true,reason:score.reason});
  return {...review,issues,version:visualReviewVersion,pass:review.pass&&!issues.some(i=>i.blocking)};
 }finally{await rm(dir,{recursive:true,force:true});}
}
