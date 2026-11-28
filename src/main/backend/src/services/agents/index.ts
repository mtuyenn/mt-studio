import {sourceImages,fingerprint,fileIdentity,codeIdentity,visualSource} from '../artifacts';
import {designPictures,photoRoles,referenceBoard,recentPictures} from '../designPictures';
import {recentVisuals,referenceLibrary,designOverlap,sameVisualIdea,validateArtAssets} from '../creative';
import {checkSceneContent,contentKey} from '../sceneContent';
import {correctSceneText} from '../sceneCorrection';
import {activity,writeJob} from '../activity';
import {voice} from '../voice';
import {z} from 'zod';

import {detail,checkpoint,logEvent,progress} from '../../models/studio';
import {ingest} from '../ingest';
import {FactExtractorAgent} from './FactExtractorAgent';
import {CreativeDirectorAgent,sceneInstructions,directionScene,paintScene,reviseDirection} from './StoryboardAgent';
import {QACriticAgent,sourceReviewInput} from './QACriticAgent';
import {ask,model} from './cli';
import {motionDirection} from './motionDirection';
import {agentSkill} from './agentSkills';
import {compileScene} from '../sceneCode';
import {contactSheet} from '../render';
import {rm} from 'node:fs/promises';
import {visualReviewVersion,type Detail,type Plan,type TimelineState} from '../../../../../shared/types';

export function briefFor(d:Detail){return {topic:d.topic,designNote:d.state.designNote,channelProfile:d.channelProfile,skill:d.skill?.instructions||'',channel:d.channel,format:d.format,visualIdentity:d.plan?.visualIdentity||d.state.story?.visualIdentity,artDirection:d.plan?.artDirection||d.state.story?.artDirection,settings:d.skill?.settings||{},evidence:d.state.evidence,images:d.sources.filter(s=>!s.error&&s.media&&s.kind!=='text').map(s=>({id:s.id,kind:s.kind,media:s.kind==='pdf'?undefined:s.media,pages:s.analysis?.pages?.map(({text,...p})=>p),boxes:s.analysis?.boxes||[]})),request:d.sources.filter(s=>s.kind==='text').map(s=>s.extracted)};}
export async function repairScenes(d:Detail,issues:{scene?:number;reason:string}[]){
 const current=d.state.story;
 const fixed=await ask(z.object({edits:z.array(z.object({index:z.number().int().nonnegative(),scene:directionScene}))}),await agentSkill('direction')+'\nChỉ sửa nội dung/định hướng của các cảnh có vấn đề được chỉ ra. index là chỉ số từ 0. Không trả cảnh không đổi. Chưa viết mã; giữ tự do sáng tạo, chỉ sửa đúng lỗi dữ kiện/yêu cầu.',{brief:briefFor(d),copy:d.state.copy,scenes:current.scenes,issues});
 const result=structuredClone(current);
 for(const edit of fixed.edits){if(!result.scenes[edit.index])throw Error('AI trả ID cảnh không tồn tại');result.scenes[edit.index]=edit.scene;}
 if(!fixed.edits.length)throw Error('AI không trả cảnh sửa cho lỗi đã phát hiện');await checkpoint(d.id,'story',result);return result;
}
export async function creativeStage(id:string,stage:string){
 let d=await detail(id);const brief=briefFor(d);const cached=d.state[stage];if(cached&&stage!=='creative')return cached;
 if(stage==='evidence'){
  const sources:Detail['sources']=[];for(const s of d.sources)sources.push(s.kind==='pdf'?s:s.analysis?.vision&&!s.error?s:await ingest(s));
  const result=await activity('Agent nguồn đang đọc và đối chiếu tư liệu',10,()=>FactExtractorAgent(sources,msg=>logEvent(id,'Nguồn',msg)));await checkpoint(id,stage,result);return result;
 }
 if(stage==='creative'){
  const context=d.state.designcontext||{recentVisuals:await recentVisuals(d),references:await referenceLibrary()};
  context.board=await referenceBoard(context.references);
  let priorPictures=d.state.priorpictures;
  if(!priorPictures?.length){
   priorPictures=await recentPictures(context.recentVisuals);
   await checkpoint(id,'priorpictures',priorPictures);
  }
  const styleImages=await designPictures(context.board,priorPictures);
  context.comparison=d.state.designNote?'Requested redesign: compare to previous work.':'Earlier channel work for continuity and variety; user-specified branding and creative constraints take priority.';
  context.photoRoles=photoRoles(0,0,context.board,priorPictures.length);
  await checkpoint(id,'designcontext',context);
  let result=await CreativeDirectorAgent({...brief,...context,artDirection:undefined},styleImages);
  const compare=async(candidate:typeof result)=>{

   if(!candidate.repeatRequested&&context.recentVisuals.some((r:any)=>sameVisualIdea(candidate.visualIdentity,r.visualIdentity)))
    return 'The proposed material, layout and imagery repeat the previous concept.';
   return designOverlap(candidate.visualIdentity,candidate.repeatRequested?[]:context.recentVisuals,{request:brief.request,designNote:brief.designNote},
    styleImages.slice(context.board?1:0),{scenes:candidate.scenes,copy:candidate.copy});
  };
  let overlap=await compare(result);
  if(overlap){
   await logEvent(id,'Chỉ đạo hình ảnh',overlap);
   result=await CreativeDirectorAgent({...brief,...context,artDirection:undefined,feedback:overlap},styleImages);
   overlap=await compare(result);
   if(overlap)throw Error('Ý tưởng/kịch bản Gemini chưa đạt sau khi nhận phản hồi: '+overlap);
  }
  validateArtAssets(d,result.scenes);
  result.scenes=result.scenes.map((scene,index)=>({...scene,sceneId:scene.sceneId||'scene-'+(index+1)}));
  const {copy,...story}=result;
  const repairhistory=[...d.state.repairhistory||[],...(d.state.repairs?.rounds?.length?[{creativeKey:d.state.stepkeys?.creative,repairs:d.state.repairs}]:[])];
  await writeJob(id,"state=JSON_SET(state,'$.creative',CAST(? AS JSON),'$.copy',CAST(? AS JSON),'$.story',CAST(? AS JSON),'$.repairs',CAST(? AS JSON),'$.repairhistory',CAST(? AS JSON))",[JSON.stringify(result),JSON.stringify(copy),JSON.stringify(story),JSON.stringify({version:1,rounds:[]}),JSON.stringify(repairhistory)]);
  return result;
 }
 if(stage==='qa'){
  for(let round=0;round<3;round++){
   d=await detail(id);const story=d.state.story;const localIssues:{agent:'StoryboardAgent';scene?:number;reason:string}[]=[];
   for(const [i,s] of story.scenes.entries())if(s.tsx)try{await compileScene(s.tsx);}catch(e){localIssues.push({agent:'StoryboardAgent' as const,scene:i+1,reason:'Cảnh '+(i+1)+': '+(e as Error).message});}
   const consumedReviewInput=await sourceReviewInput({...briefFor(d),sources:d.sources},d.state.copy,story,await sourceImages(d.sources));
   const qa=localIssues.length?{pass:false,issues:localIssues}:await activity('Đang chờ AI kiểm tra kịch bản với nguồn gốc',52,async()=>QACriticAgent({...briefFor(d),sources:d.sources},d.state.copy,story,await sourceImages(d.sources)));
   const current=await detail(id);
   if(consumedReviewInput!==await sourceReviewInput({...briefFor(current),sources:current.sources},current.state.copy,current.state.story,await sourceImages(current.sources)))
    throw Error('Đầu vào kiểm tra nguồn đã thay đổi trong lúc Gemini xử lý; kết quả chưa được dùng.');
   const reviewinput={input:consumedReviewInput,hash:fingerprint(qa)};
   await checkpoint(id,'reviewinput',reviewinput);
   await checkpoint(id,'review',qa);const history=d.state.repairs;if(history?.rounds.at(-1)?.kind==='source'){history.rounds.at(-1).recheck=qa;await checkpoint(id,'repairs',history);}
   if(qa.pass&&qa.issues.length===0){
    const copy=d.state.copy;const p:Plan={engine:'agy · '+model,warning:d.state.evidence.omitted.join(' · '),angle:copy.angle,title:copy.title,keywords:copy.keywords,captions:copy.captions,caption:copy.captions[d.channel],price:copy.price,cta:copy.cta,facts:d.state.evidence.facts,...story};
    // A factual/story repair must not discard already checked scene code when
    // the artist's actual visual specification is unchanged.
    for(const scene of p.scenes){const old=d.plan?.scenes.find(s=>s.sceneId===scene.sceneId);const visual=(s:Plan['scenes'][number])=>({visualBrief:s.visualBrief,screenText:s.screenText,source:s.source,background:s.background});if(old?.tsx&&d.plan?.artDirection===p.artDirection&&fingerprint(visual(old))===fingerprint(visual(scene)))scene.tsx=old.tsx;}
    await writeJob(id,'plan=?',[JSON.stringify(p)]);await checkpoint(id,stage,true);return true;
   }
   await logEvent(id,'Kiểm tra nội dung',qa.issues.map(i=>i.reason).join(' · '));if(round===2){await checkpoint(id,'stopreason','two-round-exhaustion');throw Error('Nội dung còn lỗi cần xử lý: '+qa.issues.map(i=>i.reason).join(' · '));}
   const repairHistory=d.state.repairs||{version:1,rounds:[]};
   let repair=repairHistory.rounds.find((r:any)=>r.kind==='source'&&r.status==='pending');
   if(!repair){if(repairHistory.rounds.filter((r:any)=>r.kind==='source').length>=2){await checkpoint(id,'stopreason','two-round-exhaustion');throw Error('Source fidelity remains unresolved after two creative rounds');}repair={number:repairHistory.rounds.length+1,kind:'source',status:'pending',findings:qa};repairHistory.rounds.push(repair);await checkpoint(id,'repairs',repairHistory);}
   const revision=repair.proposal||await reviseDirection(briefFor(d),{...story,copy:d.state.copy},qa.issues);
   repair.proposal=revision;repair.status='checked';repair.changes={before:{story,copy:d.state.copy},after:revision};
   const {copy:revisedCopy,...revisedStory}=revision;
   await writeJob(id,"state=JSON_SET(state,'$.copy',CAST(? AS JSON),'$.story',CAST(? AS JSON),'$.repairs',CAST(? AS JSON))",[JSON.stringify(revisedCopy),JSON.stringify(revisedStory),JSON.stringify(repairHistory)]);
  }
 }
 if(stage==='art'){
  if(!d.plan)throw Error('Chưa có nội dung được kiểm tra');
  const scenes=d.plan.scenes;
  const artist=Promise.all([agentSkill('scene'),motionDirection(),model,await codeIdentity(['src/services/agents/StoryboardAgent.ts','src/services/sceneCode.ts'])]);
  let next=0,completed=0,failure:unknown;
  const worker=async()=>{while(next<scenes.length&&!failure){const i=next++;const key='scene'+String(scenes[i].sceneId||i).replace(/[^a-z0-9]/gi,'').toLowerCase();const segment=d.format==='video'&&scenes[i].line.trim()?await voice(scenes[i].line,d.brand):null;const images=await sourceImages(d.sources.filter(s=>s.id===scenes[i].source).map(s=>visualSource(s,scenes[i].sourcePage)));
   const roles=photoRoles(images.length,0,d.state.designcontext?.board,d.state.priorpictures?.length||0);
   images.push(...await designPictures(d.state.designcontext?.board,d.state.priorpictures));
   const otherScenes=[scenes[i-1],scenes[i+1]].filter(Boolean).map(s=>({sceneId:s.sceneId,brief:s.visualBrief}));
   const {images:allImages,...shared}=briefFor(d);const localBrief={...shared,photoRoles:roles,evidence:{facts:[]},approvedWording:{line:scenes[i].line,screenText:scenes[i].screenText},images:allImages.filter(s=>s.id===scenes[i].source)};
   if(failure)return;
   const input=fingerprint({artist:await artist,brief:localBrief,scene:{...scenes[i],tsx:undefined,backdrop:undefined},segment,index:i,otherScenes,images:await Promise.all(images.map(fileIdentity))});
   const cached=d.state[key]?.input===input?d.state[key]:undefined;
   try{
   if(cached)await logEvent(id,'Dùng lại','Cảnh '+(i+1)+' · Nội dung, hình tiền cảnh và tài nguyên còn khớp');
   const tsx=cached?.tsx||(await paintScene(localBrief,{...scenes[i],narration:segment},i,otherScenes,images)).tsx;
   if(!cached)await checkpoint(id,key,{tsx,input});scenes[i].tsx=tsx;
   try{await compileScene(tsx);}catch(e){const fixed=await ask(z.object({tsx:z.string()}),await agentSkill('scene')+'\n'+sceneInstructions+'\nSửa đúng lỗi biên dịch này, giữ nguyên thiết kế và nội dung.',{tsx,error:(e as Error).message});await compileScene(fixed.tsx);scenes[i].tsx=fixed.tsx;await checkpoint(id,key,{...fixed,input});}
   let audit=cached?.audit?.key===contentKey(scenes[i],d.plan!.facts)?cached.audit:await checkSceneContent(scenes[i],d.plan!.facts);
   let corrections=cached?.corrections??0;
   await checkpoint(id,key,{tsx:scenes[i].tsx,input,audit,corrections});
   while(!audit.pass&&corrections<3){
    await logEvent(id,'Kiểm tra cảnh '+(i+1),audit.issues.join(' · '));
    scenes[i].tsx=await correctSceneText(scenes[i],audit.issues);
    corrections++;
    await checkpoint(id,key,{tsx:scenes[i].tsx,input,corrections});
    audit=await checkSceneContent(scenes[i],d.plan!.facts);
    await checkpoint(id,key,{tsx:scenes[i].tsx,input,audit,corrections});
   }
   if(!audit.pass)throw Error('Dừng trước khi render: cảnh '+(i+1)+' thêm nội dung chưa duyệt: '+audit.issues.join(' · '));
   await checkpoint(id,key,{tsx:scenes[i].tsx,input,audit,corrections});
   completed++;await logEvent(id,'Remotion','Đã dựng cảnh '+(i+1)+'/'+scenes.length);await progress(id,'Dựng đồ họa Remotion · '+completed+'/'+scenes.length,56+Math.round(8*completed/scenes.length));
   }catch(e){failure=e;await logEvent(id,'Cảnh '+(i+1)+' gặp lỗi',(e as Error).message+' · Đã giữ checkpoint; các lượt đang chạy sẽ kết thúc, không khởi tạo thêm cảnh.');throw e;}
  }};
  const concurrency=Number(process.env.AGY_SCENE_CONCURRENCY||3);if(!Number.isInteger(concurrency)||concurrency<1||concurrency>6)throw Error('AGY_SCENE_CONCURRENCY cần nằm trong khoảng 1–6');
  const settled=await Promise.allSettled(Array.from({length:Math.min(concurrency,scenes.length)},()=>worker()));const rejected=settled.find(r=>r.status==='rejected');if(rejected?.status==='rejected')throw rejected.reason;if(failure)throw failure;await writeJob(id,'plan=?',[JSON.stringify(d.plan)]);await checkpoint(id,'art',true);return true;
 }
 throw Error('Không có công đoạn '+stage);
}
const visualResult=z.object({issues:z.array(z.object({scene:z.number().int().positive(),reason:z.string().min(1),kind:z.enum(['render','text','facts','request','quality','aesthetic'])}))});
export async function inspectVisual(timeline:TimelineState,context:unknown){
 const {sheets,dir}=await contactSheet(timeline);
 try{
  const review=await ask(visualResult,await agentSkill('review')+'\nQuan sát tất cả các trang contact sheet của khung hình thực tế. Chỉ báo lỗi render, chữ, dữ kiện hoặc yêu cầu rõ ràng có bằng chứng cụ thể. Aesthetic là gợi ý, không chặn xuất. Không coi ảnh mẫu là bằng chứng toàn bộ chuyển động hay âm thanh; không áp hạn ngạch từ, cảnh, thời lượng, font hay phong cách.',{format:timeline.format,context},sheets);
  const issues=review.issues.map(issue=>({...issue,blocking:issue.kind!=='aesthetic'}));
  return {issues,version:visualReviewVersion,pass:!issues.some(issue=>issue.blocking)};
 }finally{await rm(dir,{recursive:true,force:true});}
}
