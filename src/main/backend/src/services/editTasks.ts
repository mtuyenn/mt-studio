import {videoSubject} from './agents/agentSkills';
import {detail,checkpoint} from '../models/studio';
import {writeJob} from './activity';
import {fingerprint,sourceImages} from './artifacts';
import {requestTimelineEdit,requestImageSceneEdit,applyTimelineEdit,applyRomanPronunciation,type TimelineEdit} from './chatEdit';
import {compileScene,patchScene,insertUnderlay} from './sceneCode';
import {contentKey,checkSceneContent,sceneContentContext} from './sceneContent';
import {correctSceneText} from './sceneCorrection';
import {reviewSourceChanges} from './sourceReviewCache';
import type {Detail} from '../../../../shared/types';

const editRequest=(d:Detail)=>d.state.request||d.state.postrepair?.request;
export const editUnitKey=(scene:string,round?:number)=>'editunit'+(round||0)+fingerprint(scene).slice(0,24);
function currentProposal(d:Detail,round?:any):TimelineEdit{
 const proposal=round?.patch||d.state.editwork?.proposal;
 if(!proposal)throw Error('n8n must obtain an edit proposal first');
 return proposal;
}
export async function proposeEditTask(id:string){
 const d=await detail(id),request=editRequest(d);
 if(!request||(d.state.request&&request.expectedRevision!==d.output?.id))throw Error('Edit revision changed');
 const input=fingerprint({request,skill:d.skill,brand:d.brand,channelProfile:d.channelProfile});
 if(d.state.editwork?.input===input)return {proposed:!!d.state.editwork.proposal,assembled:!!d.state.editwork.result};
 const roman=await applyRomanPronunciation(d,request.timeline,request.caption,request.instruction);
 const work=roman?{input,result:roman}:request.imageScenes?{input}:{input,proposal:await requestTimelineEdit(d,request.timeline,request.caption,request.instruction,request.selectedScene)};
 await checkpoint(id,'editwork',work);
 return {proposed:'proposal' in work,assembled:!!roman};
}
export async function proposeImageTask(id:string,scene:string,round?:any){
 const d=await detail(id),request=editRequest(d);
 if(!request?.imageScenes?.includes(scene))throw Error('Scene was not selected for image editing');
 const timeline=round?d.state.timeline:request.timeline;
 const findings=round?.findings?.issues.filter((i:any)=>i.blocking&&timeline.tracks.visual[i.scene-1]?.scene===scene);
 const input=fingerprint({timeline,request,findings,profile:d.skill});
 const key='editimage'+(round?.number||0)+fingerprint(scene).slice(0,24);
 if(d.state[key]?.input!==input){
  const edit=await requestImageSceneEdit(d,timeline,scene,request.instruction,findings);
  await checkpoint(id,key,{input,edit});
 }
 return {scene};
}
export async function collectImagesTask(id:string,round?:any){
 const d=await detail(id);
 if(round)round=d.state.repairs.rounds.find((r:any)=>r.number===round.number);
 const ids:string[]=round?[...new Set<string>(round.findings.issues.filter((i:any)=>i.blocking&&i.scope!=='caption').map((i:any)=>d.state.timeline.tracks.visual[i.scene-1]?.scene))]:d.state.request.imageScenes;
 const edits=ids.map(scene=>d.state['editimage'+(round?.number||0)+fingerprint(scene).slice(0,24)]?.edit);
 if(edits.some(edit=>!edit))throw Error('n8n has not completed all assigned image proposals');
 const proposal={summary:'Sửa ảnh trong các cảnh đã chọn',edits};
 if(round){round.patch=proposal;await checkpoint(id,'repairs',d.state.repairs);}
 else await checkpoint(id,'editwork',{...d.state.editwork,proposal});
 return {proposed:true};
}
export async function editedSceneTask(id:string,sceneId:string,operation:'audit'|'repair-text',round?:any){
 const d=await detail(id),proposal=currentProposal(d,round);
 const edit=proposal.edits.find(e=>e.scene===sceneId);
 if(!edit||edit.operation==='remove')throw Error('No code edit assigned to this scene');
 const timeline=round?d.state.timeline:editRequest(d).timeline;
 const clip=timeline.tracks.visual.find((c:any)=>c.scene===sceneId);
 let tsx=edit.replacements?patchScene(clip?.tsx!,edit.replacements):edit.tsx??clip?.tsx;
 if(edit.underlay)tsx=insertUnderlay(tsx!,edit.underlay.before,edit.underlay.jsx);
 if(!tsx)throw Error('Missing edited scene TSX');
 const original=d.plan?.scenes.find(s=>s.sceneId===sceneId);
 const line=edit.line??timeline.tracks.voice.find((v:any)=>v.scene===sceneId)?.text??clip?.text??'';
 const scene={...original,sceneId,line,source:null,tsx};
 const context=sceneContentContext(d,scene);
 const input=contentKey(scene,context),key=editUnitKey(sceneId,round?.number);
 let work=d.state[key]?.input===input?d.state[key]:{input,tsx,corrections:0};
 if(operation==='repair-text'){
  if(!work.audit||work.audit.pass)throw Error('No edited scene finding to repair');
  work.tsx=await correctSceneText({...scene,tsx:work.tsx},work.audit.issues,context);delete work.audit;
  work.corrections++;
 }
 await compileScene(work.tsx);
 if(operation==='audit'&&work.audit?.key!==contentKey({...scene,tsx:work.tsx},context))work.audit=await checkSceneContent({...scene,tsx:work.tsx},context);
 await checkpoint(id,key,work);
 return {sceneId,pass:work.audit?.pass===true,issues:work.audit?.issues||[],corrections:work.corrections};
}
export async function assembledEdit(d:Detail,round?:any){
 const proposal=currentProposal(d,round),verified:Record<string,{input:string;tsx:string}>={};
 for(const edit of proposal.edits){
  if(edit.tsx===undefined&&!edit.replacements&&!edit.underlay)continue;
  const work=d.state[editUnitKey(edit.scene,round?.number)];
  if(!work?.audit?.pass)throw Error('Edited scene has not passed QA: '+edit.scene);
  verified[edit.scene]=work;
 }
 const timeline=round?d.state.timeline:editRequest(d).timeline;
 return applyTimelineEdit(d,timeline,d.state.caption??editRequest(d).caption,proposal,editRequest(d).instruction,verified,!!round);
}
export async function commitEditTask(id:string){
 const d=await detail(id),result=d.state.editwork?.result||await assembledEdit(d);
 await writeJob(id,"state=JSON_SET(state,'$.timeline',CAST(? AS JSON),'$.caption',?,'$.edit',?)",[JSON.stringify(result.timeline),result.caption,result.summary]);
 return {assembled:true};
}
export async function editedSourceReviewTask(id:string){
 const d=await detail(id),timeline=d.state.timeline;
 const request=editRequest(d);
 const wordingChanged=(d.state.caption??request.caption)!==request.caption||
  fingerprint(timeline.tracks.voice.map((v:any)=>({scene:v.scene,text:v.text})))!==fingerprint(request.timeline.tracks.voice.map((v:any)=>({scene:v.scene,text:v.text})));
 const prior=d.state.editqacache||request.priorSourceReview;
 const knownFailure=d.state.editqa?.pass===false||prior?.review?.pass===false;
 if(!wordingChanged&&!knownFailure)return {pass:true,reused:true,issues:[]};
 const story={scenes:timeline.tracks.visual.filter((c:any)=>c.scene!=='channel-outro').map((c:any)=>({sceneId:c.scene,line:timeline.tracks.voice.find((v:any)=>v.scene===c.scene)?.text||c.text||''}))};
 const checked=await reviewSourceChanges({videoSubject:videoSubject(d),request:request.instruction,format:d.format,channel:d.channel,channelProfile:d.channelProfile,skill:d.skill?.instructions,sources:d.sources},{captions:{[d.channel]:d.state.caption??request.caption}},story,await sourceImages(d.sources),prior);
 const qa=checked.review;
 await writeJob(id,"state=JSON_SET(state,'$.editqa',CAST(? AS JSON),'$.editqacache',CAST(? AS JSON))",[JSON.stringify(qa),JSON.stringify(checked.cache)]);
 return {pass:qa.pass&&!qa.issues.length,issues:qa.issues,reused:checked.reused,scoped:checked.scoped};
}
