import {sourcePassages,relevantPassages} from '../repairSources';
import {sourceImages,fingerprint,fileIdentity,codeIdentity} from '../artifacts';
import {designPictures,photoRoles,referenceBoard,recentPictures,backdropPictures} from '../designPictures';
import {recentVisuals,referenceLibrary,designOverlap,sameVisualIdea,explicitVisualReuse,validateArtAssets,visualIdentitySchema,type DesignFinding,type StoryIssue} from '../creative';
import {activity,writeJob} from '../activity';
import {z} from 'zod';

import {detail,checkpoint,logEvent} from '../../models/studio';
import {CreativeDirectorAgent,backdropSchema,directionScene} from './StoryboardAgent';
import {QACriticAgent,sourceReviewInput,reviewCatalog} from './QACriticAgent';
import {copy as copySchema} from './CopywriterAgent';
import {ask,model} from './cli';
import {directionAgentConfig,sceneAgentConfig,agentModelLabel} from './modelRouting';
import {agentSkill,videoSubject,briefSubject,subjectInstructions} from './agentSkills';
import {contactSheet} from '../render';
import {rm} from 'node:fs/promises';
import {visualReviewVersion,type Detail,type Plan,type TimelineState} from '../../../../../shared/types';

export function briefFor(d:Detail){
 const {referenceVideos,referenceGroups,productionSkills,algorithmTrace,...brandSettings}=d.skill?.settings||{};
 return {videoSubject:videoSubject(d),topic:d.topic,designNote:d.state.designNote,channelProfile:d.channelProfile,skill:d.skill?.instructions||'',channel:d.channel,format:d.format,visualIdentity:d.plan?.visualIdentity||d.state.story?.visualIdentity,artDirection:d.plan?.artDirection||d.state.story?.artDirection,settings:brandSettings,evidence:d.state.evidence,images:d.sources.filter(s=>!s.error&&s.media&&s.kind!=='text').map(s=>({id:s.id,kind:s.kind,media:s.kind==='pdf'?undefined:s.media,pages:s.analysis?.pages?.map(({text,...p})=>p),boxes:s.analysis?.boxes||[]})),...(d.skill?.settings.algorithmTrace?{algorithmTrace:d.sources.find(s=>s.analysis?.reader==='algorithm-trace-v1')?.extracted}:{}),request:d.sources.filter(s=>s.kind==='text'&&s.analysis?.reader!=='algorithm-trace-v1').map(s=>s.extracted)};}
type CreativePlan=Awaited<ReturnType<typeof CreativeDirectorAgent>>;
const forStoryReview=({keywords:_k,sounds:_s,...scene}:Plan['scenes'][number])=>({...scene,backdrop:scene.backdrop?{...scene.backdrop,svg:!!scene.backdrop.svg}:undefined});
function identified<P extends Pick<Plan,'scenes'>>(candidate:P):P{
 const scenes=candidate.scenes.map((scene,i)=>({...scene,sceneId:scene.sceneId||'scene-'+(i+1)}));
 if(new Set(scenes.map(scene=>scene.sceneId)).size!==scenes.length)throw Error('Kịch bản trả mã cảnh bị trùng');
 return {...candidate,scenes};
}
function findingsText(finding:DesignFinding){return [finding.duplicateReason,...finding.storyIssues.map(issue=>`${issue.sceneId}: ${issue.reason}`)].filter(Boolean).join(' · ');}
const storyOutline=(scenes:Plan['scenes'])=>scenes.map((scene,index)=>({sceneId:scene.sceneId!,position:index+1,heading:scene.screenText?.[0]||scene.beat||'',summary:scene.line.slice(0,160)}));

export async function patchStoryScenes<P extends Pick<Plan,'scenes'|'visualIdentity'>>(candidate:P,issues:StoryIssue[],request:unknown):Promise<{candidate:P;changed:Plan['scenes']}>{
 const selected=new Set(issues.map(issue=>issue.sceneId));
 const targets=candidate.scenes.filter(scene=>scene.sceneId&&selected.has(scene.sceneId));
 if(!targets.length||targets.length!==selected.size)throw Error('Nhận xét kịch bản không khớp mã cảnh');
 const targetIds=targets.map(scene=>scene.sceneId!);
 const useScene=directionScene.omit({sceneId:true}).partial().extend({backdrop:backdropSchema.optional()});
 const groups=z.array(z.object({sceneId:z.string(),beats:z.array(useScene).min(1).max(3)}))
  .refine(edits=>edits.length===targetIds.length&&targetIds.every(id=>edits.filter(edit=>edit.sceneId===id).length===1),{message:'Return exactly one repair for every supplied scene ID'});
 const result=await activity('Đang chỉnh nhịp riêng các cảnh bị báo',32,async()=>ask(groups,
  await agentSkill('direction',briefSubject(request))+'\nFix only the supplied story defects using the current client brief. Preserve the visual identity and factual meaning, qualifiers and exceptions. For an overview, first condense redundant examples and inventories into clear main ideas; splitting a long list into more scenes alone does not resolve a request for less detail. Split into up to three beats only when distinct essential actions still need separate treatment. Update visualBrief when the wording or sequence changes so old labels and crowded staging are not inherited. Return only changed fields on the first beat. Extra beats need their complete narration, screenText and matching visualBrief. The outline includes unchanged opening/ending context: keep those scenes, copy and design untouched. This is a plan, no TSX.',
  {storySceneRepair:true,request,identity:candidate.visualIdentity,outline:storyOutline(candidate.scenes),issues,targets:targets.map(forStoryReview)},undefined,[],{role:'direction',effort:'high'}));
 const edits=new Map(result.map(group=>[group.sceneId,group.beats]));
 const occupied=new Set(candidate.scenes.map(scene=>scene.sceneId));
 const childId=(parent:string)=>{let index=2,id:string;do{id=parent.slice(0,65)+'-beat-'+index++;}while(occupied.has(id));occupied.add(id);return id;};
 const revised=candidate.scenes.flatMap(scene=>{
  const beats=scene.sceneId?edits.get(scene.sceneId):undefined;
  if(!beats)return [scene];
  return beats.map((beat,index)=>({...scene,...(index?{line:'',screenText:[],sounds:undefined}:{}),...beat,sceneId:index===0?scene.sceneId!:childId(scene.sceneId!)}));
 });
 const changed=revised.filter(scene=>!candidate.scenes.includes(scene));
 if(fingerprint(revised)===fingerprint(candidate.scenes))throw Error('Agent kịch bản chưa sửa các cảnh được báo');
 return {candidate:identified<P>({...candidate,scenes:revised}),changed};
}
type SourceFindings={issues:{agent:string;scene?:number;reason:string}[];checks?:{candidateId:number;result:string;reason:string}[];coverage?:{source:number;quote:string;claim:string}[]};
function compactSourceFindings(d:Detail,story:unknown,qa:SourceFindings,copy:unknown=d.state.copy){
 const units=reviewCatalog([],copy,story,d.format,d.channel).candidateUnits;
 return qa.issues.map(issue=>{
  const check=qa.checks?.find(check=>{const unit=units.find(unit=>unit.id===check.candidateId);return unit&&issue.reason===unit.text+': '+check.result+' · '+check.reason;});
  return check?{...issue,candidateId:check.candidateId,reason:check.reason}:issue;
 });
}
export async function repairSourceWording(d:Detail,story:{scenes:Plan['scenes']},qa:SourceFindings,currentCopy=d.state.copy){
 const issues=compactSourceFindings(d,story,qa,currentCopy);
 const schema=z.object({
  copy:copySchema.partial().extend({captions:copySchema.shape.captions.partial().optional()}).optional(),
  scenes:z.array(z.object({sceneId:z.string(),line:z.string().optional(),screenText:z.array(z.string()).optional(),visualBrief:z.string().optional()})),
 });
 const scoped=issues.every(issue=>issue.agent==='CopywriterAgent'||(issue.scene!==undefined&&!!story.scenes[issue.scene-1]?.sceneId));
 const copyTarget=!scoped||issues.some(issue=>issue.agent==='CopywriterAgent');
 const targets=story.scenes.filter((_,index)=>!scoped||issues.some(issue=>issue.agent==='StoryboardAgent'&&issue.scene===index+1));
 const claims=[...targets.flatMap(s=>[s.line,...s.screenText||[]]),...(copyTarget?[currentCopy.captions[d.channel]]:[])];
 const sources=relevantPassages(sourcePassages(d.sources),[...claims,...issues.map(i=>i.reason)],(qa.coverage||d.state.review?.coverage||[]).filter((c:any)=>claims.includes(c.claim)));
 const patch=await activity('Đang sửa đúng chữ hoặc lời đọc bị QA chặn',53,async()=>ask(schema,
  await agentSkill('direction',videoSubject(d))+'\nFix only the evidenced factual defects using the selected client brief, including its current duration/detail revision. Return changed fields and affected scene IDs only. Keep a requested overview concise: narrow or remove disputed secondary examples instead of expanding every legal list and definition. Preserve material qualifiers and exceptions for retained claims. A changed field contains its complete replacement text. Preserve unaffected wording and scene order. Literal visible wording belongs in screenText. Only for a scene with hasArtwork=false, you may update visualBrief to keep staging consistent, referring to screenText entries without duplicating literal copy. For hasArtwork=true preserve visualBrief and artwork. Return only the selected publishing-channel caption when needed; no other visual fields or TSX.',
  {sourceWordingRepair:true,brief:{channel:d.channel,channelProfile:d.channelProfile,skill:d.skill?.instructions,designNote:d.state.designNote,request:briefFor(d).request},copy:copyTarget?{captions:{[d.channel]:currentCopy.captions[d.channel]}}:undefined,scenes:targets.map(({sceneId,line,screenText,visualBrief,tsx})=>({sceneId,line,screenText,hasArtwork:!!tsx,...(!tsx?{visualBrief}:{})})),sources,issues},undefined,[],{role:'direction',effort:'high'}));
 const edits=new Map(patch.scenes.map(({sceneId,...fields})=>[sceneId,fields]));
 if((!copyTarget&&patch.copy)||Object.keys(patch.copy?.captions||{}).some(channel=>channel!==d.channel)||edits.size!==patch.scenes.length||[...edits.keys()].some(id=>!targets.some(scene=>scene.sceneId===id)))throw Error('Bản sửa dữ kiện thay đổi phần ngoài phạm vi QA');
 if([...edits].some(([id,fields])=>fields.visualBrief!==undefined&&targets.find(scene=>scene.sceneId===id)?.tsx))throw Error('Bản sửa dữ kiện không được đổi chỉ đạo cảnh đã có artwork');
 const copy=copySchema.parse({...currentCopy,...patch.copy,captions:{...currentCopy.captions,...patch.copy?.captions}});
 const scenes=story.scenes.map(scene=>({...scene,...(scene.sceneId?edits.get(scene.sceneId):undefined)}));
 if(fingerprint([copy,scenes])===fingerprint([currentCopy,story.scenes]))throw Error('Agent kịch bản chưa sửa phần dữ kiện bị QA chặn');
 return {...story,scenes,copy};
}
export type CreativeOperation='develop'|'review'|'repair-background'|'repair-story'|'commit';
// One operation per request. Workflow branches and repair budgets belong to n8n.
export async function creativeTask(id:string,operation:CreativeOperation){
 const d=await detail(id),brief=briefFor(d);
  const context={...d.state.designcontext,recentVisuals:d.state.designcontext?.recentVisuals??await recentVisuals(d),references:await referenceLibrary(d)};
  context.board=await referenceBoard(context.references);
  const priorPictures=[...new Map<string, {file:string;hash:string;draftId?:string}>(
   [...(d.state.priorpictures||[]),...await recentPictures(context.recentVisuals)].map(picture=>[picture.hash,picture])
  ).values()];
  await checkpoint(id,'priorpictures',priorPictures);
  const styleImages=await designPictures(context.board,priorPictures);
  context.comparison=d.state.designNote?'Requested redesign: compare to previous work.':'Earlier channel work for continuity and variety; user-specified branding and creative constraints take priority.';
  context.photoRoles=photoRoles(0,0,context.board,priorPictures.length);
  context.priorStyles=priorPictures.map((picture,index)=>({photoIndex:index+Number(!!context.board),draftId:picture.draftId??d.id}));
  await checkpoint(id,'designcontext',context);
  const input={...brief,...context,artDirection:undefined};
  const key=fingerprint({input,director:directionAgentConfig(),instructions:await agentSkill('direction',videoSubject(d)),styleImages:await Promise.all(styleImages.map(fileIdentity)),
   schema:z.toJSONSchema(visualIdentitySchema),code:await codeIdentity(['src/services/agents/StoryboardAgent.ts','src/services/agents/cli.ts','src/services/agents/codexCli.ts','src/services/agents/modelRouting.ts','src/services/agents/agentJson.ts'])});
  const develop=(feedback?:string)=>CreativeDirectorAgent({...input,feedback},styleImages).then(identified);
  let work:{key:string;original:CreativePlan;finding?:DesignFinding;productionNotes?:StoryIssue[];repairCount?:number;repair?:{candidate:CreativePlan;sceneIds?:string[];issues?:StoryIssue[]};review?:{key:string;finding:DesignFinding|null}}=d.state.creativework;
  if(work?.key!==key){
   if(operation!=='develop')throw Error('Creative inputs changed; n8n must run develop first');
    work={key,original:await develop()};
   await checkpoint(id,'creativework',work);
  }else await logEvent(id,'Dùng lại','Kịch bản đã viết · Tiếp tục kiểm tra hoặc sửa đúng cảnh');
  let result=work.repair?.candidate||work.original;
  work.repairCount??=work.repair?1:0;
  if(work.repair)work.repair.issues??=work.finding?.storyIssues||[];
  const designRequest={format:d.format,videoSubject:brief.videoSubject,request:brief.request,designNote:brief.designNote,channelProfile:brief.channelProfile,skill:brief.skill};
  const compare=async(candidate:CreativePlan):Promise<DesignFinding|undefined>=>{
   const repeat=explicitVisualReuse(candidate,[...brief.request,brief.designNote,brief.channelProfile?.instructions,brief.skill]);
   if(!repeat&&context.recentVisuals.some((r:any)=>sameVisualIdea(candidate.visualIdentity,r.visualIdentity)))
    return {duplicateReason:'The proposed material, layout and imagery repeat the previous concept.',storyIssues:[]};
   validateArtAssets(d,candidate.scenes);
   const backdrops=await backdropPictures(d,candidate.scenes);
   return designOverlap(candidate.visualIdentity,repeat?[]:context.recentVisuals,designRequest,
    repeat?[]:styleImages.slice(context.board?1:0),{scenes:candidate.scenes.map(forStoryReview),copy:candidate.copy},backdrops);
  };
  const reviewerCode=fingerprint([model,await subjectInstructions('review',videoSubject(d)),await codeIdentity(['src/services/creative.ts','src/services/agents/index.ts'])]);

 if(operation==='develop')return {developed:true};
 if(operation==='review'){
   const sceneIds=work.repair?.sceneIds;
   const reviewKey=fingerprint({result,sceneIds,request:designRequest,reviewerCode});
   let overlap:DesignFinding|undefined;
   if(work.review?.key===reviewKey)overlap=work.review.finding||undefined;
   else{
    overlap=sceneIds
     ? await designOverlap(result.visualIdentity,[],designRequest,[],{scenes:result.scenes.filter(scene=>sceneIds.includes(scene.sceneId!)).map(forStoryReview),copy:undefined,scope:{outline:storyOutline(result.scenes),previousIssues:work.repair?.issues||[]}})
     : await compare(result);
    work.review={key:reviewKey,finding:overlap||null};work.finding=overlap;
    await checkpoint(id,'creativework',work);
   }
   const reviewedIds=sceneIds||result.scenes.map(scene=>scene.sceneId!);
   work.productionNotes=[...(work.productionNotes||[]).filter(note=>!reviewedIds.includes(note.sceneId)),...(overlap?.productionNotes||[])];

   await checkpoint(id,'creativework',work);
   return {pass:!overlap||(!overlap.duplicateReason&&!overlap.storyIssues.length),finding:overlap,repairCount:work.repairCount};
 }
 if(operation==='repair-background'||operation==='repair-story'){
   const overlap=work.finding;
   if(!overlap)throw Error('No creative QA finding to repair');
   if((operation==='repair-background')!==!!overlap.duplicateReason)throw Error('n8n selected an incompatible creative repair agent');
   const before=fingerprint(result);
    if(operation==='repair-background'){
     const schema=z.object({visualIdentity:visualIdentitySchema,artDirection:z.string(),scenes:z.array(z.object({
      sceneId:z.enum(result.scenes.map(s=>s.sceneId!) as [string,...string[]]),backdrop:backdropSchema,visualBrief:z.string(),
     })).length(result.scenes.length)});
     const revised=await activity('Đang đổi ý tưởng nền của video',32,()=>ask(schema,
      'Replace the repeated visual setting with an independently composed setting suited to this story. Keep all narration, visible factual words and story order. Return a new identity and production SVG/media backdrops plus matching foreground direction for every supplied scene ID exactly once. Change spatial composition, materials and setting, beyond recoloring or renaming the old idea. Keep output concise. Address any supplied story findings through visual presentation.',
      {backdropRedesign:true,findings:overlap,identity:result.visualIdentity,scenes:result.scenes.map(forStoryReview),recent:context.recentVisuals},styleImages,[],{role:'direction'}));
     if(new Set(revised.scenes.map(s=>s.sceneId)).size!==result.scenes.length)throw Error('Bản đổi nền trả mã cảnh bị trùng.');
     const scenes=result.scenes.map(s=>({...s,...revised.scenes.find(replacement=>replacement.sceneId===s.sceneId)}));
     work.repair={candidate:identified({...result,visualIdentity:revised.visualIdentity,artDirection:revised.artDirection,scenes})};
    }
    else{
     let repair:{candidate:CreativePlan;changed:Plan['scenes']};
     try{repair=await patchStoryScenes(result,overlap.storyIssues,designRequest);}
     catch(error){
      if((error as Error).message==='Agent kịch bản chưa sửa các cảnh được báo'){work.repairCount=3;await checkpoint(id,'creativework',work);}
      throw error;
     }
     work.repair={candidate:repair.candidate,sceneIds:repair.changed.map(scene=>scene.sceneId!),issues:overlap.storyIssues};
    }
   result=work.repair!.candidate;
   if(before===fingerprint(result)){work.repairCount=3;await checkpoint(id,'creativework',work);throw Error('Agent kịch bản chưa thay đổi phần kịch bản bị báo lỗi; đã giữ checkpoint.');}
   work.repairCount++;work.review=undefined;
   await checkpoint(id,'creativework',work);

   return {repaired:true,repairCount:work.repairCount};
 }
 if(work.finding&&(work.finding.duplicateReason||work.finding.storyIssues.length))throw Error('Creative QA has not passed');
  validateArtAssets(d,result.scenes);
  const {copy,...story}=result;
  const repairhistory=[...d.state.repairhistory||[],...(d.state.repairs?.rounds?.length?[{creativeKey:d.state.stepkeys?.creative,repairs:d.state.repairs}]:[])];
  await checkpoint(id,'productionnotes',Object.fromEntries(result.scenes.map(s=>[s.sceneId,(work.productionNotes||[]).filter(note=>note.sceneId===s.sceneId).map(note=>note.reason)])));
  await writeJob(id,"state=JSON_SET(JSON_REMOVE(state,'$.creativework'),'$.creative',CAST(? AS JSON),'$.copy',CAST(? AS JSON),'$.story',CAST(? AS JSON),'$.repairs',CAST(? AS JSON),'$.repairhistory',CAST(? AS JSON))",[JSON.stringify(result),JSON.stringify(copy),JSON.stringify(story),JSON.stringify({version:1,rounds:[]}),JSON.stringify(repairhistory)]);
  return result;

}

export async function sourceReviewTask(id:string,operation:'review'|'repair'|'commit'){
 const d=await detail(id),story=d.state.story;
 if(!story||!d.state.copy)throw Error('Missing creative output');
 const input=await sourceReviewInput({...briefFor(d),sources:d.sources},d.state.copy,story,await sourceImages(d.sources));
 if(operation==='review'){
  const cached=d.state.review;
  const last=d.state.repairs?.rounds.at(-1),base=last?.kind==='source'&&last.status==='checked'?last.changes?.before:undefined;
  const validBase=base&&cached&&d.state.reviewinput?.hash===fingerprint(cached)&&d.state.reviewinput.input===await sourceReviewInput({...briefFor(d),sources:d.sources},base.copy,base.story,await sourceImages(d.sources));
  const focus=validBase?{copy:base.copy,story:base.story,review:cached,findings:compactSourceFindings(d,base.story,last.findings,base.copy).map(i=>i.reason),claims:last.findings.issues.flatMap((i:any)=>i.agent==='CopywriterAgent'?[base.copy.captions[d.channel]]:(i.scene?[base.story.scenes[i.scene-1]]:base.story.scenes).filter(Boolean).flatMap((s:any)=>[s.line,...s.screenText||[]]))}:undefined;
  const qa=cached&&d.state.reviewinput?.input===input&&d.state.reviewinput.hash===fingerprint(cached)?cached:
   await activity('QA dữ kiện',52,async()=>QACriticAgent({...briefFor(d),sources:d.sources},d.state.copy,story,focus?[]:await sourceImages(d.sources),focus));
  const current=await detail(id);
  if(input!==await sourceReviewInput({...briefFor(current),sources:current.sources},current.state.copy,current.state.story,await sourceImages(current.sources)))throw Error('Source QA inputs changed');
  await writeJob(id,"state=JSON_SET(state,'$.reviewinput',CAST(? AS JSON),'$.review',CAST(? AS JSON))",[JSON.stringify({input,hash:fingerprint(qa)}),JSON.stringify(qa)]);
  const history=d.state.repairs;
  if(history?.rounds.at(-1)?.kind==='source'){history.rounds.at(-1).recheck=qa;await checkpoint(id,'repairs',history);}
  return {pass:qa.pass&&qa.issues.length===0,issues:qa.issues};
 }
 const qa=d.state.review;
 if(!qa||d.state.reviewinput?.input!==input||d.state.reviewinput.hash!==fingerprint(qa))throw Error('Current source QA is required');
 if(operation==='repair'){
  const history=d.state.repairs||{version:1,rounds:[]};
  let round=history.rounds.find((r:any)=>r.kind==='source'&&r.status==='pending'&&r.input===input);
  if(!round){round={number:history.rounds.length+1,kind:'source',status:'pending',input,findings:qa};history.rounds.push(round);await checkpoint(id,'repairs',history);}
  const revision=round.proposal||await repairSourceWording(d,story,qa);
  round.proposal=revision;round.status='checked';round.changes={before:{story,copy:d.state.copy},after:revision};
  const {copy,...nextStory}=revision;
  await writeJob(id,"state=JSON_SET(state,'$.copy',CAST(? AS JSON),'$.story',CAST(? AS JSON),'$.repairs',CAST(? AS JSON))",[JSON.stringify(copy),JSON.stringify(nextStory),JSON.stringify(history)]);
  return {repaired:true};
 }
 if(!qa.pass||qa.issues.length)throw Error('Source QA has not passed');
 const copy=d.state.copy;
 const artist=sceneAgentConfig();
 const engine='ý tưởng/kịch bản: '+agentModelLabel(directionAgentConfig())+'; QA: agy · '+model+'; dựng: '+agentModelLabel(artist);
 const plan:Plan={engine,warning:d.state.evidence.omitted.join(' · '),angle:copy.angle,title:copy.title,keywords:copy.keywords,captions:copy.captions,caption:copy.captions[d.channel],price:copy.price,cta:copy.cta,facts:d.state.evidence.facts,...story};
 for(const scene of plan.scenes){const old=d.plan?.scenes.find(s=>s.sceneId===scene.sceneId);const visual=(s:Plan['scenes'][number])=>({visualBrief:s.visualBrief,screenText:s.screenText,source:s.source,sourcePage:s.sourcePage,background:s.background});if(!scene.tsx&&old?.tsx&&d.plan?.artDirection===plan.artDirection&&fingerprint(visual(old))===fingerprint(visual(scene)))scene.tsx=old.tsx;}
 await writeJob(id,'plan=?',[JSON.stringify(plan)]);await checkpoint(id,'qa',true);return {committed:true};
}

const visualResult=z.object({issues:z.array(z.object({scene:z.number().int().positive(),reason:z.string().min(1),kind:z.enum(['render','text','facts','request','quality','aesthetic'])}))});
export async function inspectVisual(timeline:TimelineState,context:unknown){
 const {sheets,dir}=await contactSheet(timeline);
 try{
  const review=await ask(visualResult,await agentSkill('review',briefSubject(context))+'\nQuan sát tất cả các trang contact sheet của khung hình thực tế. Chỉ báo lỗi render, chữ, dữ kiện hoặc yêu cầu rõ ràng có bằng chứng cụ thể. Aesthetic là gợi ý, không chặn xuất. Không coi ảnh mẫu là bằng chứng toàn bộ chuyển động hay âm thanh; không áp hạn ngạch từ, cảnh, thời lượng, font hay phong cách.',{format:timeline.format,context},sheets);
  const issues=review.issues.map(issue=>({...issue,blocking:issue.kind!=='aesthetic'}));
  return {issues,version:visualReviewVersion,pass:!issues.some(issue=>issue.blocking)};
 }finally{await rm(dir,{recursive:true,force:true});}
}
