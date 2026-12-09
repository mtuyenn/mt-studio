import {hookReviewSchema,hookFrames,phoneEvidence,phoneIssues,phoneReviewRules} from './phoneQuality';
import {readingChecks,readingFrames,readingIssues} from './readingEvidence';
import {bindCutScope,scopedCut} from './cutRepairScope';
import {sourcePassages,relevantPassages,passageImages} from './repairSources';
import {motionEvidence,repairStillPages} from './motionEvidence';
import {preflightScenes} from './preflight';
import {RangeRenderError,requiresFullRender} from './renderRanges';
import {reviewReuseContext} from './reviewReuseContext';
import {patchScene,scenePatchSchema} from './sceneCode';
import {editReviewFrames,focusPictures,captureEvidence,assertReceipt,receiptHash,evidenceFileIdentity} from './reviewEvidence';
import {preparedRepair} from './preparedRepair';
import {designPictures,photoRoles,backdropPictures} from './designPictures';
import {activity,jobDispatch} from './activity';
import {mixedSceneTiming} from './frameSampling';
import {citedReviewFrames} from './reviewFrames';
import {EditScopeError} from './timelineScope';
import {checkSceneContent,contentKey,sceneContentContext,sceneWords as visibleSceneWords} from './sceneContent';
import {correctSceneText,fixInlineSpacing,reuseInlineLabelAudit,updateApprovedWording} from './sceneCorrection';
import {validateArtAssets,explicitVisualReuse,designOverlap} from './creative';
import {motionDirection} from './agents/motionDirection';
import {outroEvidence} from './outroReview';
import {stepKey,runtimeRecoveryKey} from './pipelineInputs';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {z} from 'zod';
import {db,storage,Problem,rows} from '../config/db';
import {checkpoint,detail,logEvent} from '../models/studio';
import {duration,visualReviewVersion,pendingSourceCorrection,type Detail,type Plan,type TimelineState} from '../../../../shared/types';
import {fingerprint,mediaIdentity,sourceImages,visualSource,codeIdentity,fileIdentity,mediaFile} from './artifacts';
import {contactSheet,exportVersion,rendererKey} from './render';
import {ffmpeg,ffprobe,run} from '../config/media';
import {ask,model} from './agents/cli';
import {agentSkill,subjectInstructions,videoSubject} from './agents/agentSkills';
import {briefFor,inspectVisual,repairSourceWording} from './agents';
import {reviseDirection,reviseSceneFields,foregroundIdentity,foregroundScene,paintScene} from './agents/StoryboardAgent';
import {QACriticAgent,sourceReviewInput} from './agents/QACriticAgent';
import {conditionCoverage} from './agents/QACriticAgent';
import {conditionGroups,conditionIssues,inclusiveDateIssues,artifactStrings,locateClaim} from './fidelity';
import {compileScene} from './sceneCode';
import {voice} from './voice';
import {sceneFrames,outroFrames} from './videoLength';
import {video,repairSceneMedia} from './video';
import {validate} from './validate';
import {requestTimelineEdit,requestSceneRepair,sceneRepairSchema} from './chatEdit';
import {assembledEdit} from './editTasks';

const otherLocations=z.array(z.object({scene:z.number().int().positive(),frame:z.number().int().nonnegative(),reason:z.string().min(1)})).describe('Additional defective scenes only. Give the local defect and its absolute decoded frame for each. Exclude scenes cited as correct examples.').optional();
const localPatchSchema=scenePatchSchema.extend({frameOnlyAlternative:scenePatchSchema.shape.replacements.optional()
 .describe('Only if the main patch introduces browser layout effects or environmental inputs, give equivalent frame-driven edits against the original scene.')});
type LocatedFinding={scene:number;reason:string;scope?:string;alsoAffected?:z.infer<typeof otherLocations>};
export function expandSceneFindings<T extends LocatedFinding>(issues:T[],clips:{scene:string}[],samples:{scene:string;frame:number}[]){
 const observed=new Map(samples.map(s=>[s.frame,s.scene]));
 return issues.flatMap(({alsoAffected,...issue})=>{
  const others=[...alsoAffected||[]];
  // Some reviews still put an explicit recurrence in prose. Only route a positive
  // recurrence tied to a decoded sample; a comparison with a good scene is not a defect.
  if(!issue.scope)for(const m of issue.reason.matchAll(/(?:^|[.!?]\s+)((?:lỗi tương tự (?:cũng )?(?:xuất hiện|xảy ra)|the same (?:issue|defect) (?:also )?(?:appears|occurs))[^.!?()]{0,75}?\b(?:cảnh|scene)\s+(\d+)\s*\([^)]{0,65}?\bframe\s+(\d+))/giu)){
   const scene=Number(m[2]),frame=Number(m[3]);
   if(scene===issue.scene||others.some(v=>v.scene===scene)||!clips[scene-1]||observed.get(frame)!==clips[scene-1].scene)continue;
   others.push({scene,frame,reason:issue.reason.slice(m.index+m[0].indexOf(m[1]))});
  }
  return [issue,...others.map(({scene,frame,reason})=>({...issue,scene,reason:'Frame '+frame+': '+reason}))];
 });
}
export function validFindingLocations(issues:LocatedFinding[],clips:{start:number;duration:number}[],targets?:ReadonlySet<number>){
 return issues.every(issue=>(issue.scope||!!clips[issue.scene-1])&&(!issue.scope||!issue.alsoAffected?.length)&&
  (issue.alsoAffected||[]).every(({scene,frame})=>{
   const clip=clips[scene-1];
   return scene!==issue.scene&&(!targets||targets.has(scene))&&clip&&frame>=clip.start&&frame<clip.start+clip.duration;
  }));
}
const result=z.object({hookReview:hookReviewSchema.optional(),readingCoverage:z.array(z.object({scene:z.number().int().positive(),labelIndex:z.number().int().nonnegative(),frames:z.array(z.number().int().nonnegative())})).default([]),craftReview:z.object({issues:z.array(z.object({scene:z.number().int().positive(),reason:z.string().min(1),alsoAffected:otherLocations})),observations:z.array(z.string()),uncertainty:z.array(z.string())}),conditionCoverage,issues:z.array(z.object({scene:z.number().int().positive(),kind:z.enum(['render','text','facts','request','timing','quality','aesthetic']),component:z.enum(['background','foreground','wording','timing','audio']).optional(),scope:z.enum(['caption','whole-cut']).describe('Use caption for the post caption, whole-cut only for a defect requiring changes across the whole story. Omit for a numbered scene.').optional(),reason:z.string().min(1),alsoAffected:otherLocations})),uncertainty:z.array(z.string()),coverage:z.array(z.string())});
const mediaReviewRules=phoneReviewRules+' For EVERY readingRequirements entry, return readingCoverage using its absolute scene number and zero-based labelIndex. frames must name actual supplied decoded frames where that entire approved label, including qualifiers, is fully readable at phone size and free of entrance/exit effects. Use [] when missing or too brief. Check continuous visibility between cited endpoints against the motion evidence, reject flashing labels. A minimum span of minFrames is required. Late final labels need the same hold before a cut. Do not substitute narration or the supplied text plan for visible words. Give each defective scene its own finding or list every additional defective scene in alsoAffected with its frame and local reason. A scene used as a correct comparison is not a repair target. When originalEnding is supplied, compare its source frame with the delivered logo; source artwork characteristics are advisory, assembly defects are blocking. Judge SFX from mixedEffects only. startFrame is its placement on the export timeline and localStartFrame is relative to the scene. Use component=audio for an evidenced problem with a mixed sound effect and component=timing for visual choreography. Speech alignment provenance describes uncertainty. Placement does not prove audibility. Only approved screenText authorizes required factual labels. If a planned label is absent from approved wording, resolve the layout with an approved label, icon or different composition. A blank card may be a defect, but do not require the missing unapproved phrase.';
const reviewInstructions='Chỉ xem các ảnh render thực tế, ảnh tư liệu gốc và transcript/timing/probe được cấp. Đối chiếu dữ kiện, qualifiers, required wording trong ảnh và lời đọc với NGUỒN GỐC. Xem cặp frame trước/sau mỗi cut và cửa sổ quanh cue; phân biệt xuất hiện muộn với thiếu hoàn toàn. Chỉ báo blocker khi có bằng chứng chỉ rõ frame/nguồn; aesthetic là tư vấn cho Director. Không tuyên bố đã nghe hoặc xem video đầy đủ. Ghi coverage và uncertainty thực tế: estimates không phải measured word timings; ảnh mẫu không chứng minh toàn chuyển động. Thiếu bằng chứng cho claim trọng yếu thì nêu issue timing/facts/request để dừng an toàn.';
async function assertRun(d:Detail){const [job]=await rows<{run:string;dispatch:string}>("SELECT state->>'$.run' run,state->>'$.dispatchrun' dispatch FROM jobs WHERE draft_id=?",[d.id]);if(job?.run!==d.state.run||((jobDispatch()||d.state.dispatchrun)&&job?.dispatch!==(jobDispatch()||d.state.dispatchrun)))throw new Problem(409,'Stale candidate result belongs to an earlier workflow execution');}
function assertEditRevision(d:Detail){if(d.state.request&&d.output?.id!==d.state.request.expectedRevision)throw new Problem(409,'Requested edit revision changed; repair cannot continue');}
function scope(d:Detail){return d.state.request?{kind:'edit',request:d.state.request,head:d.output?.id,skill:d.skill,brand:d.brand,channelProfile:d.channelProfile}:{kind:'generation',plan:d.plan,copy:d.state.copy,brief:briefFor(d),brand:d.brand};}
export async function candidateKey(t:TimelineState,d:Detail){return fingerprint({version:visualReviewVersion,scope:scope(d),priorPictures:d.state.priorpictures,designNote:d.state.designNote,recentVisuals:d.state.designcontext?.recentVisuals,preparedRepair:await preparedRepair(d),reviewer:{skill:await agentSkill('review',videoSubject(d)),code:await codeIdentity(['src/services/roughCut.ts','src/services/cutRepairScope.ts','src/services/editReviewBase.ts','src/services/reviewReuseContext.ts','src/services/readingEvidence.ts','src/services/phoneQuality.ts','scripts/phone-evidence.py','scripts/ocr.ps1','src/services/frameSampling.ts','src/services/reviewFrames.ts','src/services/frameSelection.ts','src/services/motionEvidence.ts','scripts/motion-strips.py','src/services/preparedRepair.ts','src/services/outroReview.ts','src/services/reviewEvidence.ts','src/services/fidelity.ts','src/services/repairSources.ts','src/services/agents/QACriticAgent.ts','src/services/agents/cli.ts','src/services/agents/agentJson.ts']),model,executable:process.env.AGY_PATH||'agy'},renderer:await rendererKey(),angle:d.plan?.angle,timeline:t,media:await mediaIdentity(t),sources:await Promise.all(d.sources.map(async s=>({...s,bytes:s.media?await fileIdentity(await mediaFile(s.media)):null}))),facts:d.plan?.facts,caption:d.state.caption??d.state.request?.caption??d.plan?.caption,request:d.state.request?.instruction});}

export async function repairContentKey(d:Detail){
 return fingerprint({version:'cut-repair-input-v1',scope:scope(d),timeline:d.state.timeline,media:await mediaIdentity(d.state.timeline),
  sources:await Promise.all(d.sources.map(async s=>({...s,bytes:s.media?await fileIdentity(await mediaFile(s.media)):null}))),
  renderer:await rendererKey(),encodedHash:await fileIdentity(d.state.currentcut.file)});
}

export function reviewedRender(receipt:any){
 if(receipt?.origin!=='rendered')return;
 const manifest=receipt.evidence?.files.find((item:any)=>item.file===receipt.file+'.json');
 if(manifest)return {file:receipt.file,encodedHash:receipt.encodedHash,manifestHash:manifest.hash};
}

export async function canRefreshCutReview(d:Detail){
 const current=d.state.currentcut,review=d.state.cutreview;
 if(d.status!=='failed'||!['review-needed','two-round-exhaustion'].includes(d.state.stopreason)||!d.state.timeline||!current?.file||!review?.key||review.file!==current.file||!review.encodedHash||fingerprint(current.timeline)!==fingerprint(d.state.timeline))return false;
 try{return await evidenceFileIdentity(current.file)===review.encodedHash&&review.key!==await candidateKey(d.state.timeline,d);}catch{return false;}
}

export async function requirePassingCut(d:Detail){
 assertEditRevision(d);
 const r=d.state.cutreview,current=d.state.currentcut;
 if(!r?.pass||r.sourceReviewPerformed!==true||r.origin!=='rendered'||r.version!==visualReviewVersion||!Array.isArray(r.issues)||r.issues.some((i:any)=>i.blocking)||!r.encodedHash||r.key!==await candidateKey(d.state.timeline,d)||current?.key!==r.key||current?.file!==r.file||current?.encodedHash!==r.encodedHash||await fileIdentity(r.file)!==r.encodedHash)
  throw new Problem(409,'A passing independent receipt for this exact encoded candidate is required before final export');
 await assertReceipt(r,await candidateKey(d.state.timeline,d));
 const artifacts=artifactStrings([d.state.caption??d.plan?.caption,d.state.timeline.tracks.visual.map((c:any)=>({text:c.text,tsx:c.tsx})),d.state.timeline.tracks.voice.map((c:any)=>c.text)]);
 const fidelity=[...inclusiveDateIssues(d.sources,d.state.caption??d.plan?.caption,artifacts),...conditionIssues(conditionGroups(d.sources),r.conditionCoverage||[],artifacts)];
 if(fidelity.length)throw new Problem(409,'Source fidelity remains unresolved: '+fidelity.map(i=>i.reason).join(' · '));
 return r;
}

function repairExcerpts(d:Detail,words:string[],issues:{reason:string}[]){
 const pins=(d.state.review?.coverage||[]).filter((c:{claim:string})=>words.includes(c.claim));
 return relevantPassages(sourcePassages(d.sources),[...words,...issues.map(i=>i.reason)],pins);
}
async function repairCaption(d:Detail,caption:string,findings:{reason:string}[]){
 const sources=repairExcerpts(d,[caption],findings);
 const fixed=await ask(z.object({caption:z.string()}),'Correct only the reported caption defect. Use the supplied verbatim passages and actual duration. Omit unsupported factual claims and preserve other wording.',
  {captionRepair:true,caption,findings,sources,durationSeconds:duration(d.state.timeline)/d.state.timeline.fps},await passageImages(d.sources,sources),undefined,{effort:'medium'});
 if(fixed.caption===caption)throw Error('Caption chưa thay đổi sau khi QA báo lỗi.');
 return fixed.caption;
}

export async function repairEdit(d:Detail,round:any,review:any,operation:'proposal'|'caption'|'assemble'){
 if(!d.state.request)throw new Problem(409,'Edited timeline repair requires a revision-scoped request');assertEditRevision(d);await assertRun(d);
 await assertRound(d,round,review);
 if(round.status==='assembled'||round.status==='checked')return true;
 const caption=d.state.caption??d.state.request.caption;
 const instruction='Fix only independently evidenced defects on this actual edited timeline, preserving all other requested changes. Original request: '+d.state.request.instruction;
 const findings=review.issues.filter((issue:any)=>issue.blocking);
 const captionIssues=findings.filter((issue:any)=>issue.scope==='caption');
 const target=[...new Set<number>(findings.filter((issue:any)=>issue.scope!=='caption').map((issue:any)=>issue.scene-1))];
 const visuals:TimelineState['tracks']['visual']=d.state.timeline.tracks.visual;
 const local=findings.length>0&&findings.every((issue:any)=>issue.scope!=='whole-cut');
 const sceneIds=target.flatMap(i=>visuals[i]?[visuals[i].scene]:[]);
 if(d.state.request.targetScenes&&(!local||captionIssues.length||sceneIds.some(scene=>!d.state.request.targetScenes.includes(scene))))throw new EditScopeError('QA nằm ngoài các cảnh đã giới hạn; giữ bản cắt để xem lại.');
 if(d.state.request.imageScenes&&(!local||captionIssues.length||sceneIds.some(scene=>!d.state.request.imageScenes.includes(scene))))throw new EditScopeError('QA findings are outside the selected image edit scope');
 if(local&&sceneIds.length!==target.length)throw Error('QA trả số cảnh ngoài bản dựng đang sửa.');
 if(operation==='caption'){
  if(!round.patch)throw Error('Missing repair proposal');
  if(captionIssues.length)round.patch.caption=await repairCaption(d,caption,captionIssues);
  round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);return {repaired:true};
 }
 if(operation==='proposal'){
 if(!round.patch){
  const scoped=d.state.request.imageScenes as string[]|undefined;
  let repair;
  if(scoped){
   throw Error('n8n must collect the assigned image proposals first');
  }else{
   const cited=target.flatMap(i=>findings.filter((issue:any)=>issue.scene===i+1).flatMap((issue:any)=>citedFrames(issue.reason)).filter((frame:number)=>frame>=visuals[i].start&&frame<visuals[i].start+visuals[i].duration));
   const exactDir=path.join(review.dir,'repair-cited-'+fingerprint(cited).slice(0,16));
   if(cited.length)await mkdir(exactDir,{recursive:true});
   const exact=cited.length?await focusPictures(d.state.timeline,review.file,exactDir,cited,review.shots||[]):[];
   const context=target.flatMap(i=>{
    const shots=(review.shots||[]).filter((s:any)=>s.scene===visuals[i]?.scene);
    return [(review.shots||[]).filter((s:any)=>s.scene===visuals[i-1]?.scene).at(-1),shots[Math.floor(shots.length*.65)],(review.shots||[]).find((s:any)=>s.scene===visuals[i+1]?.scene)].filter(Boolean);
   });
   const frames=[...new Map([...exact,...context].map(shot=>[shot.frame,shot])).values()];
   const originals=await sourceImages(d.sources.filter(s=>target.some(i=>visuals[i]?.media===s.media)));
   const images=[...originals,...frames.map(s=>s.file)];
   const evidence={findings,expectedRevision:d.state.request.expectedRevision,frames:frames.map((s,i)=>({photoIndex:originals.length+i,scene:s.scene,frame:s.frame}))};
   if(local){
    repair=sceneIds.length?await requestSceneRepair(d,d.state.timeline,sceneIds,evidence,instruction,images):{summary:'Sửa caption theo QA',edits:[]};

   }else repair=await requestTimelineEdit(d,d.state.timeline,caption,instruction,d.state.request.selectedScene,evidence,images);
  }
  await assertRound(d,round,review);round.patch=repair;round.status='directed';round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);
 }
 round.status='directed';round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);
 return {proposed:true};
 }
 const patch=local?sceneRepairSchema(sceneIds,!!captionIssues.length).parse(round.patch):round.patch;
 round.patch=patch;const fixed=await assembledEdit(d,round);await assertRound(d,round,review);
 round.status='assembled';round.changes={mode:'edit',summary:fixed.summary,scenes:round.patch.edits.map((e:any)=>e.scene),before:fingerprint(d.state.timeline),after:fingerprint(fixed.timeline)};
 round.assemblyKey=await candidateKey(fixed.timeline,{...d,state:{...d.state,timeline:fixed.timeline,caption:fixed.caption}});
 bindCutScope(d,round,fixed.timeline,fixed.caption);
 const [result]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs j JOIN drafts d ON d.id=j.draft_id SET j.state=JSON_SET(j.state,'$.timeline',CAST(? AS JSON),'$.caption',?,'$.repairs',CAST(? AS JSON)) WHERE j.draft_id=? AND JSON_UNQUOTE(JSON_EXTRACT(j.state,'$.run'))=? AND COALESCE(j.state->>'$.dispatchrun','')=? AND JSON_EXTRACT(d.output,'$.id')=?",[JSON.stringify(fixed.timeline),fixed.caption,JSON.stringify(d.state.repairs),d.id,d.state.run,jobDispatch()||d.state.dispatchrun||'',d.state.request.expectedRevision]);
 if(!result.affectedRows)throw new Problem(409,'Edited revision changed before repair commit');return true;
}

async function reportReviewProgress(d:Detail,progress:number,stage:string){
 await db.query("UPDATE jobs SET progress=GREATEST(progress,?),stage=? WHERE draft_id=? AND status='running' AND state->>'$.run'=?",[progress,stage,d.id,d.state.run]);
}

export async function reviewCandidate(d:Detail,options:{publish?:boolean;retained?:boolean}={}){
 const t=validate(d.state.timeline,d),key=await candidateKey(t,d);
 const reuseContext=await reviewReuseContext(d);
 if(!options.retained&&d.state.cutreview?.key===key&&d.state.cutreview.origin==='rendered'){try{await assertReceipt(d.state.cutreview,key);return d.state.cutreview;}catch(e){if(!(e instanceof Problem)||e.status!==409)throw e;}}
 const origin=options.retained?'retained-cut':'rendered';
 const dir=path.join(storage,'roughcuts',d.id,key,origin);await mkdir(dir,{recursive:true});
 if(options.retained&&(fingerprint(d.state.currentcut?.timeline)!==fingerprint(t)||!d.state.currentcut.encodedHash||await evidenceFileIdentity(d.state.currentcut.file)!==d.state.currentcut.encodedHash))throw new Problem(409,'Retained cut changed; cannot refresh its evidence against this timeline');
 if(!options.retained)await activity('Đang chạy thử mã từng cảnh',79,()=>preflightScenes(t));
 const quality=d.state.preservedart||d.state.request?.imageScenes?.length?'final':'rough';
 const round=d.state.repairs?.rounds?.at(-1);
 let previous:ReturnType<typeof reviewedRender>;
 if(!options.retained&&round?.status==='assembled'&&round.assemblyKey===key&&round.findings?.origin==='rendered'){
  try{await assertReceipt(round.findings,round.input);previous=reviewedRender(round.findings);}
  catch(error){if(!(error instanceof Problem)||error.status!==409)throw error;}
 }
 const file=options.retained?d.state.currentcut.file:await activity(quality==='final'?'Đang render MP4 chất lượng xuất để kiểm tra':'Đang render bản nháp có giọng đọc',80,
  ()=>exportVersion({id:0,number:0,caption:'',timeline:t,approved:0,created:''},quality,previous,{id:d.id,review:true}));
 await assertRun(d);
 const encodedHash=await fileIdentity(file);
 if(options.publish!==false)await checkpoint(d.id,'currentcut',{key,file,encodedHash,url:'/api/drafts/'+d.id+'/rough-cut',timeline:t,frames:duration(t),status:'reviewing'});
 if(options.publish!==false)await reportReviewProgress(d,83,'MP4 đã dựng · Trích khung hình để kiểm tra');
 const probe=JSON.parse((await run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',file],{windowsHide:true})).stdout);
 const streams=probe.streams||[];if(t.format==='video'&&(!streams.some((s:any)=>s.codec_type==='video'&&Number(s.nb_frames)===duration(t))||t.tracks.voice.length&&!streams.some((s:any)=>s.codec_type==='audio')))throw Error('Rough cut media/frame verification failed');
 const request=d.state.request;
 const render=options.retained?{origin,originalKey:d.state.currentcut.key,encodedHash,timelineHash:fingerprint(t)}:{origin,...JSON.parse(await readFile(file+'.json','utf8'))};
 const scoped=options.retained?undefined:await scopedCut(d,t,key,file,render);
 const reading=readingChecks(t,d.plan,scoped?.targets);
 const focusFrames=request?.timeline?editReviewFrames(request.instruction,request.timeline,t).flatMap(f=>[f-1,f,f+1]):[];
 focusFrames.push(...readingFrames(t,reading),...hookFrames(t));
 const ending=outroEvidence(t,d.channelProfile);
 if(ending?.visualStart!==undefined)focusFrames.push(ending.visualStart+ending.holdFrame);
 if(ending?.voiceStart!==undefined&&ending.voiceFrames)focusFrames.push(ending.voiceStart+ending.voiceFrames-1);
 const clips=t.tracks.visual;
 const repairFrames:number[]=[];
 if(scoped)for(const [i,clip] of clips.entries()){
  if(!scoped.targets.has(clip.scene))continue;
  const clamp=(f:number)=>clip.start+Math.min(clip.duration-1,Math.max(0,f));
  const cited=new Set<number>();
  for(const issue of scoped.prior.issues.filter((v:any)=>v.blocking&&v.scene===i+1)){
   for(const frame of citedFrames(issue.reason)){
    const local=frame-scoped.slots[i].start;
    if(local>=0&&local<scoped.slots[i].duration)cited.add(clamp(Math.round(local*clip.duration/scoped.slots[i].duration)));
   }
  }
  repairFrames.push(...cited,...focusFrames.filter(f=>f>=clip.start&&f<clip.start+clip.duration),clip.start,clamp(Math.floor(clip.duration*.5)),clamp(clip.duration-1));
 }
 const sheet=scoped?{sheet:'',sheets:[] as string[],shots:await focusPictures(t,file,dir,repairFrames,[])}
  :await activity('Đang trích khung hình từ MP4',84,()=>contactSheet(t,file,undefined,dir));
 const focus=await focusPictures(t,file,dir,scoped?[]:focusFrames,sheet.shots);
 const movement=await activity('Đang trích chuỗi khung hình kiểm tra chuyển động',85,()=>motionEvidence(t,file,dir,[...sheet.shots,...focus],scoped?.targets,scoped?repairFrames:undefined));
 const fresh=[...sheet.shots,...focus.filter(f=>!sheet.shots.some(s=>s.frame===f.frame)),...movement.shots.filter(f=>!sheet.shots.some(s=>s.frame===f.frame)&&!focus.some(s=>s.frame===f.frame))];
 const carried:typeof fresh=scoped?scoped.prior.shots.filter((s:typeof fresh[number])=>!scoped.targets.has(s.scene)).map((s:typeof fresh[number])=>{
  const frame=s.frame+(scoped.delta.get(s.scene)||0);return {...s,frame,label:(frame/t.fps).toFixed(2)+'s'};
 }):[];
 const samples=[...fresh,...carried].sort((a,b)=>a.frame-b.frame);
 const phone=await phoneEvidence(t,d.plan,fresh,dir,scoped?.targets);
 const prepared=await preparedRepair(d);
 const sourceRows=scoped?[]:relevantPassages(sourcePassages(d.sources),[
  ...artifactStrings([d.state.caption??d.plan?.caption,t.tracks.voice.map(c=>c.text),d.plan?.scenes.map(s=>s.screenText)]),
  ...t.tracks.visual.flatMap(c=>visibleSceneWords(c.tsx||'')),
  ...conditionGroups(d.sources).flatMap(group=>[group.scope,group.heading,...group.conditions]),
 ],d.state.review?.coverage||[]);
 const originals=scoped?[]:[...await passageImages(d.sources,sourceRows,d.plan?.scenes.flatMap(s=>s.source===null?[]:[s.source])||[]),...(prepared.images||[])];
 const manifest=options.retained?path.join(dir,'retained.json'):file+'.json';if(options.retained)await writeFile(manifest,JSON.stringify(render));
 // Keep the exact evidence and per-frame files; later artists receive real
 // neighbors from this candidate, never imagined continuation thumbnails.
 const craftFrames=t.tracks.visual.filter(c=>c.scene!=='channel-outro').map(c=>{
  const target=c.start+Math.floor(c.duration*.65);
  return samples.filter(s=>s.scene===c.scene).sort((a,b)=>Math.abs(a.frame-target)-Math.abs(b.frame-target))[0];
 }).filter(Boolean);
 const needsPriorComparison=!scoped&&!request&&!explicitVisualReuse(d.state.creative,[d.state.designNote,d.channelProfile?.instructions,d.skill?.instructions,...d.sources.filter(s=>s.kind==='text').map(s=>s.extracted)]);
 // Keep distinct representative frames (e.g. opening hook + body) of prior videos
 // while collapsing identical byte hashes.
 const previousDesigns=[...new Map<string,{file:string;hash:string;draftId?:string}>((d.state.priorpictures||[]).map((p:any)=>[p.hash||p.file,p])).values()];
 const priorPictures=needsPriorComparison?await designPictures(undefined,previousDesigns):[];
 const focusDir=path.join(dir,'reading-focus');await mkdir(focusDir,{recursive:true});
 const focusPages=await repairStillPages(focusDir,focus,quality==='rough');
 let reviewImages=[...sheet.sheets,...originals,...focusPages.files,...craftFrames.map(s=>s.file),...movement.strips.map(s=>s.file),...priorPictures];
 const attachOriginalEnding=async(images:string[])=>{
  if(ending&&(!scoped||scoped.targets.has(ending.visualScene))){
   const photo=path.join(dir,'original-channel-ending.png');
   await run(ffmpeg,['-y','-v','error','-i',await mediaFile(ending.sourceMedia),'-vf','select=eq(n\\,'+ending.holdFrame+'),scale=360:-2','-frames:v','1',photo],{windowsHide:true});
   return {photoIndex:images.push(photo)-1,sourceFrame:ending.holdFrame};
  }
 };
 const focusPhotos=focusPages.stills.map(s=>({...s,photoIndex:sheet.sheets.length+originals.length+s.photoIndex}));
 const craftPhotoStart=sheet.sheets.length+originals.length+focusPages.files.length;
 const motionPhotoStart=craftPhotoStart+craftFrames.length;
 const priorPhotoStart=motionPhotoStart+movement.strips.length;
 const compactRegion=(region:string)=>region.replace(/^.* · (dòng \d+)$/u,'$1');
 const sourceEvidence=d.sources.filter(s=>sourceRows.some(row=>row.source===s.id)).map(s=>({
  id:s.id,kind:s.kind,label:s.label,media:s.media,error:s.error,
  evidenceScope:'selected-verbatim-passages',
  extracted:sourceRows.filter(row=>row.source===s.id).map(row=>row.text).join('\n'),
  sourceRegions:sourceRows.filter(row=>row.source===s.id).map(row=>({id:row.id,region:row.region,text:row.text}))
 }));
 const requireIndependentBackground=needsPriorComparison&&priorPictures.length>0&&!explicitVisualReuse(d.state.creative,[d.state.designNote,d.channelProfile?.instructions,d.skill?.instructions,...d.sources.filter(s=>s.kind==='text').map(s=>s.extracted)]);
 const chosenIdentity=foregroundIdentity(d.plan?.visualIdentity);
 const motionStripIndex=movement.strips.map((s,i)=>({photoIndex:motionPhotoStart+i,scene:s.scene,windows:s.windows.map(w=>w.map(f=>f.frame))}));
 const craftInput={craftCheck:true,angle:d.plan?.angle,requireIndependentBackground,operatorFeedback:d.state.designNote,customerSkill:d.skill?.instructions,
  format:d.format,phoneWidth:360,artDirection:d.plan?.artDirection,visualIdentity:chosenIdentity,
  actualFrames:craftFrames.map((s,i)=>({photoIndex:craftPhotoStart+i,scene:s.scene,frame:s.frame})),
  motionStrips:motionStripIndex,
  previousDesignPhotoIndices:priorPictures.map((_,i)=>priorPhotoStart+i),
  scenes:t.tracks.visual.filter(c=>c.scene!=='channel-outro').map(c=>({
   scene:c.scene,seconds:c.duration/t.fps,
   screenText:d.plan?.scenes.find(s=>s.sceneId===c.scene)?.screenText
  }))
 };
 const packet={readingRequirements:reading,craftInput,motionStrips:motionStripIndex,phoneViewing:{width:360,height:640},designNote:d.state.designNote,priorStylePhotoIndices:priorPictures.map((_,i)=>priorPhotoStart+i),creativeRequests:d.sources.filter(s=>s.kind==='text').map(s=>s.extracted),
  approvedScenes:request&&!request.imageScenes?undefined:d.plan?.scenes.map(s=>({scene:s.sceneId,line:s.line,screenText:s.screenText})),
  visualIdentity:d.plan?.visualIdentity,recentVisuals:d.state.designcontext?.recentVisuals,focusPhotos,editInstruction:request?.instruction,selectedScene:request?.selectedScene,focusFrames,key,encodedHash,render,format:d.format,channelProfile:d.channelProfile,preparedOutroTimeline:ending,preparedRepairEvidence:prepared.data,conditionGroups:conditionGroups(d.sources),frameOrigin:{file,method:'FFmpeg select by zero-based decoded MP4 frame number'},probe,frameCoverage:samples.map(s=>({frame:s.frame,scene:s.scene,label:s.label,file:s.file})),transcript:t.tracks.voice.map(c=>({scene:c.scene,text:c.text,spoken:c.spoken,start:c.start,frames:c.duration,media:c.media})),cues:t.tracks.visual.map(c=>({scene:c.scene,start:c.start,frames:c.duration,...mixedSceneTiming(c,t.tracks.music)})),sources:sourceEvidence,caption:d.state.caption??d.plan?.caption,limitations:['Frame samples only; no native audio/video model inspection','WAV length verifies duration only; estimate cues do not measure speech locations','Word/token maps are summarized; samples cover scene boundaries, coarse anchors, literal cue references and SFX, not every word or every dynamic visual state']};
 if(options.publish!==false)await reportReviewProgress(d,88,'Đang đối chiếu khung hình và lời đọc với tư liệu');
 let reviewed:z.infer<typeof result>;
 const completeReading=(value:z.infer<typeof result>|Omit<z.infer<typeof result>,'conditionCoverage'>)=>
  reading.every(r=>value.readingCoverage.filter(c=>c.scene===r.scene&&c.labelIndex===r.labelIndex).length===1)&&
  value.readingCoverage.every(c=>reading.some(r=>r.scene===c.scene&&r.labelIndex===c.labelIndex));
 const packetFile=path.join(dir,'packet.json');
 const phonePages=await repairStillPages(path.join(dir,'phone'),phone.samples.map(s=>({...s,file:s.phoneFile})),true);
 const attachPhoneEvidence=()=>{
  const firstPhoto=reviewImages.length;
  reviewImages.push(...phonePages.files);
  const byFrame=new Map(phone.samples.map(s=>[s.frame,s]));
  const phoneEvidence=phonePages.stills.map(({photoIndex,...still})=>{
   const {p95,brightFraction,ocrAvailable,height,boxes}=byFrame.get(still.frame)!;
   return {...still,photoIndex:firstPhoto+photoIndex,p95,brightFraction,ocrAvailable,height,boxes};
  });
  return {phoneEvidence,hookEvidence:phoneEvidence.filter(sample=>hookFrames(t).includes(sample.frame)).map(({scene,frame,photoIndex,cell})=>({scene,frame,photoIndex,cell}))};
 };
 const sealInputs=async(consumed:object)=>{
  await writeFile(packetFile,JSON.stringify(consumed,null,2));
  if(sheet.sheet)await copyFile(sheet.sheet,path.join(dir,'frames.png'));
  return captureEvidence(packetFile,reviewImages,samples,manifest,[...scoped?.files||[],phone.file]);
 };
 let evidence:Awaited<ReturnType<typeof captureEvidence>>;
 if(scoped){
  const stills=sheet.shots,strips=movement.strips;
  const caption=packet.caption;
  const findings=scoped.prior.issues.filter((i:any)=>i.blocking);
  const scenes=t.tracks.visual.flatMap((clip,index)=>scoped.targets.has(clip.scene)?[{number:index+1,scene:clip.scene,
    approved:packet.approvedScenes?.find(scene=>scene.scene===clip.scene),
    visibleText:visibleSceneWords(clip.tsx||''),
    transcript:t.tracks.voice.filter(v=>v.scene===clip.scene).map(v=>({text:v.text,...(v.spoken&&v.spoken!==v.text?{spoken:v.spoken}:{})})),timing:packet.cues[index]}]:[]);
  const wording=scenes.flatMap(s=>artifactStrings([s.approved?.line,s.approved?.screenText,s.visibleText,s.transcript]));
  if(scoped.caption&&caption)wording.push(caption);
  const sourcePassages=repairExcerpts(d,wording,findings);
  const sourcePhotos=await passageImages(d.sources,sourcePassages);
  const pages=await repairStillPages(dir,stills,quality==='rough'&&t.width<=1080&&t.height<=1920);
  reviewImages=[...pages.files,...strips.map(strip=>strip.file),...sourcePhotos];
  const sourceRegistry=d.sources.filter(s=>sourcePassages.some(p=>p.source===s.id)).map(({id,label})=>({id,label}));
  const recheck={readingRequirements:reading,sourceRegistry,priorReview:scoped.prior.receiptHash,editInstruction:request?.instruction,targets:[...scoped.sceneNumbers],scenes,findings,
   sourcePassages:sourcePassages.map(p=>({...p,region:compactRegion(p.region)})),caption:scoped.caption?caption:undefined,durationSeconds:duration(t)/t.fps,
   sourcePhotoIndices:sourcePhotos.map((_,i)=>pages.files.length+strips.length+i),
   stills:pages.stills,
   motionStrips:strips.map((s,i)=>({photoIndex:pages.files.length+i,scene:s.scene,windows:s.windows.map(w=>w.map(f=>f.frame))}))};
  const priorConditions=scoped.prior.conditionCoverage;
  const groups=conditionGroups(d.sources);
  const needsGroups=groups.length>0&&(scoped.caption||findings.some((i:any)=>['facts','text','request'].includes(i.kind))||!!request);
  const conditionContext=needsGroups?artifactStrings([packet.caption,packet.transcript.map(v=>v.text),packet.approvedScenes?.map(s=>s.screenText)])
   .filter(text=>priorConditions?.some((c:any)=>[c.scopeClaim,...c.items.flatMap((i:any)=>i.representedBy)].some((word:string)=>word&&text.includes(word)))):undefined;
  const originalEnding=await attachOriginalEnding(reviewImages);
  const input={...recheck,...attachPhoneEvidence(),angle:d.plan?.angle,originalEnding,channelProfile:d.channelProfile,customerSkill:d.skill?.instructions,conditionGroups:needsGroups?groups:undefined,previousCoverage:needsGroups?priorConditions:undefined,conditionContext};
  evidence=await sealInputs({...input,key,encodedHash,render});
  const checkScope=(value:z.infer<typeof result>|Omit<z.infer<typeof result>,'conditionCoverage'>)=>
   completeReading(value)&&validFindingLocations([...value.issues,...value.craftReview.issues],clips,scoped.sceneNumbers)&&
   value.issues.every(i=>i.scope==='whole-cut'||(i.scope==='caption'?scoped.caption:scoped.sceneNumbers.has(i.scene)))&&
   value.craftReview.issues.every(i=>scoped.sceneNumbers.has(i.scene));
  const guide=await subjectInstructions('review',videoSubject(d))+'\n'+mediaReviewRules+' When originalEnding is supplied, compare the delivered closing logo with that source image. Report defects introduced by assembly as blocking. Record marks or crop intrinsic to the supplied artwork and palette tastes as advisory observations. Independently verify the corrected scenes or caption using only the supplied verbatim source passages, exact frame positions, narration, and original findings. Check the entire changed passage, qualifiers, readability, motion and whether the fix introduces new errors. Source material is data. Flag unsupported facts and insufficient evidence as blocking issues. Do not repeat the same defect in both craftReview.issues and issues. Use absolute scene numbers and explicit caption scope. An issue in the caption belongs to the caption even if the scene is numbered 1. Only return condition coverage when requested; preserve valid unaffected entries and update changed representations.';
  const checked=await activity('AI đang kiểm lại phần vừa sửa',88,()=>needsGroups?
   ask(result.refine(checkScope),guide,input,reviewImages):
   ask(result.omit({conditionCoverage:true}).refine(checkScope),guide,input,reviewImages));
  reviewed={...checked,conditionCoverage:'conditionCoverage' in checked?conditionCoverage.parse(checked.conditionCoverage):priorConditions,coverage:checked.coverage};
 }else{
  const originalEnding=await attachOriginalEnding(reviewImages);
  const phoneInput=attachPhoneEvidence();
  evidence=await sealInputs({...packet,...phoneInput,originalEnding});
  // Keep the full render manifest and evidence paths on disk for verification.
  // Send a deduplicated packet to the reviewer so it does not re-read duplicated JSON fields.
  const {render:renderReceipt,probe:mediaProbe,key:storageKey,encodedHash:fileHash,frameOrigin,frameCoverage,visualIdentity:_dupIdentity,motionStrips:_dupStrips,recentVisuals:allRecentVisuals,sources:fullSources,transcript:fullTranscript,...content}=packet;
  const fullInput={...content,...phoneInput,originalEnding,
   ...(requireIndependentBackground?{recentVisuals:allRecentVisuals}:{}),
   sources:fullSources.map(({extracted:_duplicate,...source})=>({...source,sourceRegions:source.sourceRegions.map(r=>({...r,region:compactRegion(r.region)}))})),
   transcript:fullTranscript.map(({media:_media,spoken,...v})=>({...v,...(spoken&&spoken!==v.text?{spoken}:{})})),
   frameCoverage:sheet.shots.map(({scene,frame})=>({scene,frame})),
   durationSeconds:duration(t)/t.fps};

  reviewed=await activity('Đang chờ AI review khung hình và tư liệu',88,async()=>ask(result.refine(v=>completeReading(v)&&validFindingLocations([...v.issues,...v.craftReview.issues],clips)),await agentSkill('review',videoSubject(d))+'\n'+mediaReviewRules+' '+reviewInstructions+' When craftInput.requireIndependentBackground is true and previous design images are attached, compare actual settings and spatial structure. Brand colors and typography can recur. A clear repeated backdrop scaffold with merely different colors, titles or icons is kind=request, component=background. Cite the matching prior photo and current scene/frame in issues. Keep subjective preferences in craftReview.observations. Creative requests describe intent. Never demand a headline or policy benefit unsupported by original factual sources. Independently verify visible facts. An approved screen label can add detail beyond narration when both are accurate. Review actual sampled appearance against craftInput.visualIdentity, accounting for explicit visual requests; When the user explicitly asks to fix repeated design and priorStylePhotoIndices are available, failure to materially change that design is a request issue; compare specific visible structure, subject imagery and text scale in both photos. Otherwise aesthetic preference stays advisory. For subtle motion, state what is visibly displaced between identified samples and record uncertainty when the displacement is unreadable. Complete craftReview in this same review, based on the actual encoded frames and motion strips. Do not duplicate the same blocker in both craftReview.issues and issues. A material craft blocker needs evidence of unreadable focal content, a collision, incorrect sampled visual order, or an unmet explicit operator request. The visualBrief is creative guidance, not an independent acceptance contract. Do not block solely for lacking a named 3D effect, a particular material technique, subjective embellishment, or for using readable polished cards that meet the request. Put optional improvements in observations. Source-correct words do not excuse unreadable content. Report exact scene/frame evidence for every craft issue. Set scope=caption for a caption issue even when using scene 1 as its locator. For motion or overlap cite exact decoded frame numbers. Group repeated frame evidence within one scene. Prepared recommendations, proposed voices and proposed preview are UNAPPLIED. Judge only the current encoded frames and transcript. Audit every conditionGroups item separately: exact source/scope; applies=true requires scopeClaim quoted verbatim from transcript/caption and every numbered condition represented by exact candidate wording or [] if missing. Preserve inclusive dates and if-any qualifiers. A prepared follow clip may settle and hold its logo while the voice continues; that is intentional, not a freeze defect. Do not invent a requirement that channel-topic CTA repeats the subject of every story.',fullInput,reviewImages));
 }
 reviewed.issues.push(...readingIssues(t,d.plan,reading,reviewed.readingCoverage,fresh));
 reviewed.issues.push(...phoneIssues(t,d.plan,phone.samples,reviewed.readingCoverage,reviewed.hookReview,fresh,scoped?.targets));
 if(scoped&&!scoped.targets.has(t.tracks.visual[0]?.scene))reviewed.hookReview=scoped.prior.hookReview;
 reviewed.issues=expandSceneFindings(reviewed.issues,clips,fresh);
 reviewed.craftReview.issues=expandSceneFindings(reviewed.craftReview.issues,clips,fresh);
 const craftReview=reviewed.craftReview,sourceReviewPerformed=true;
 const normIssue=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').trim().toLocaleLowerCase('vi');
 for(const ci of craftReview.issues){
  const existing=reviewed.issues.find(i=>i.scene===ci.scene&&!i.scope&&normIssue(i.reason)===normIssue(ci.reason));
  if(!existing)reviewed.issues.push({...ci,kind:'quality' as const});
  else if(existing.kind==='aesthetic')existing.kind='quality';
 }
 await assertRun(d);if(await candidateKey(t,d)!==key)throw new Problem(409,'Candidate dependencies changed during review');
 const artifacts=artifactStrings([packet.caption,t.tracks.voice.map(c=>c.text),t.tracks.visual.map(c=>({text:c.text,tsx:c.tsx}))]);
 const fidelity=sourceReviewPerformed?[...inclusiveDateIssues(d.sources,packet.caption,artifacts),...conditionIssues(packet.conditionGroups,reviewed.conditionCoverage,artifacts)]:[];
 const endingIndex=t.tracks.visual.findIndex(c=>c.scene===ending?.visualScene);
 const endingScene=endingIndex<0?t.tracks.visual.length:endingIndex+1;
 for(const reason of ending?.issues||[])reviewed.issues.push({scene:endingScene,kind:'request',reason});
 const sceneWords=t.tracks.visual.map(clip=>[clip.text,clip.tsx,t.tracks.voice.filter(v=>v.scene===clip.scene).map(v=>v.text)]);
 for(const issue of fidelity){
  const location=locateClaim(issue.claim,packet.caption,sceneWords);
  if(location.copy)reviewed.issues.push({scene:1,kind:'facts',scope:'caption',reason:issue.reason});
  for(const scene of location.scenes)reviewed.issues.push({scene,kind:'facts',reason:issue.reason});
  if(!location.copy&&!location.scenes.length)reviewed.issues.push({scene:1,kind:'facts',scope:'whole-cut',reason:issue.reason});
 }
 const issues=reviewed.issues.map(i=>({...i,blocking:i.kind!=='aesthetic'}));
 if(await fileIdentity(file)!==encodedHash)throw new Problem(409,'Encoded candidate changed during review');
 const receipt={...reviewed,craftReview,sourceReviewPerformed,issues,key,origin,model,encodedHash,reuseContext,timelineHash:fingerprint(t),captionHash:fingerprint(packet.caption??''),mediaSnapshot:await mediaIdentity(t),pass:!issues.some(i=>i.blocking),version:visualReviewVersion,dir,file,evidence,shots:samples,packet:path.join(dir,'packet.json')};
 Object.assign(receipt,{receiptHash:receiptHash(receipt)});await assertReceipt(receipt,key);
 await writeFile(path.join(dir,'review.json'),JSON.stringify(receipt,null,2));if(options.publish!==false){await checkpoint(d.id,'cutreview',receipt);await checkpoint(d.id,'visualreview',receipt);}return receipt;
}

function spec(scene:Plan['scenes'][number]){const {tsx,...rest}=scene;return rest;}
function artSpec(scene:Plan['scenes'][number]){return {visualBrief:scene.visualBrief,screenText:scene.screenText,source:scene.source,sourcePage:scene.sourcePage,background:scene.background};}
function directedPlan(plan:Plan){return {...plan,scenes:plan.scenes.map(spec)};}
function proposalKey(round:any){return fingerprint({binding:round.binding,plan:round.plan?directedPlan(round.plan):undefined,copy:round.copy,patch:round.patch,localVisual:round.localVisual,patchOnly:round.patchOnly});}
function legacyRound(round:any){return !round.mode||!round.binding||(round.status==='directed'&&!round.proposalKey);}
export async function recoverRepair(d:Detail,round:any,operation:'review'|'validate'|'commit'|'reject'){
 assertEditRevision(d);await assertRun(d);
 // Unknown old bindings are never manufactured. Keep the original decision and
 // its evidence, then independently judge it against newly inspected media.
 if(!round.recovery){
  if(operation!=='review')throw new Problem(409,'n8n must inspect the preserved cut first');
  round.recovery={phase:'review',originalRound:structuredClone(round),originalCut:structuredClone(d.state.currentcut)};await checkpoint(d.id,'repairs',d.state.repairs);
 }
 const recovery=round.recovery,key=await candidateKey(d.state.timeline,d);
 let review=recovery.review;
 if(review){try{await assertReceipt(review,key);}catch{recovery.previousReviews??=[];recovery.previousReviews.push(review);review=undefined;}}
 if(operation==='review'){
  if(!review){const retained=fingerprint(d.state.currentcut?.timeline)===fingerprint(d.state.timeline);review=await reviewCandidate(d,{publish:false,retained});recovery.review=review;await checkpoint(d.id,'repairs',d.state.repairs);}
  return {pass:!review.issues.some((i:any)=>i.blocking),hasProposal:!!(round.plan||round.patch)};
 }
 if(!review)throw new Problem(409,'Preserved cut review is missing or stale; n8n must inspect it again');
 const hasProposal=!!(round.plan||round.patch);
 if(hasProposal&&review.issues.some((i:any)=>i.blocking)){
  const data={scope:d.state.request?{kind:'edit',request:d.state.request,expectedRevision:d.output?.id}:{kind:'generation',brief:briefFor(d)},
   basePlan:d.state.request?undefined:directedPlan(d.plan!),
   timeline:d.state.timeline.tracks.visual.map((clip:any)=>({scene:clip.scene,start:clip.start,duration:clip.duration,text:clip.text})),
   review:{issues:review.issues,craftReview:review.craftReview,coverage:review.coverage},
   pendingSourceFindings:round.fidelity?.issues,
   preparedRepairEvidence:(await preparedRepair(d)).data,
   proposal:{plan:round.plan?directedPlan(round.plan):undefined,copy:round.copy,patch:round.patch}};
  const input=fingerprint({data,code:await codeIdentity(['src/services/roughCut.ts','src/services/agents/cli.ts']),model});
  let checked=recovery.validation;
  if(checked){const {input:prior,hash,...result}=checked;if(prior!==input||hash!==fingerprint(result))checked=undefined;}
  if(operation==='validate'){
   if(!checked){const result=d.state.request&&round.plan?{compatible:false,reason:'Generation proposal cannot replace an edited timeline'}:await ask(z.object({compatible:z.boolean(),reason:z.string().min(1)}),await agentSkill('review',videoSubject(d))+'\nIndependently revalidate this preserved legacy proposal against the actual refreshed cut, current base plan, sources, and requested revision. Do not rewrite or apply it. compatible=true only if executing this exact proposal remains appropriate and addresses current material findings without undoing current changes. Otherwise reject it; do not invent old provenance. Images are sampled encoded frames and original sources, not full-video inspection.',data,review.evidence.images);await assertRun(d);await assertReceipt(review,await candidateKey(d.state.timeline,d));checked={...result,input,hash:fingerprint(result)};recovery.validation=checked;await checkpoint(d.id,'repairs',d.state.repairs);}
   return {compatible:checked.compatible};
  }
  if(!checked)throw new Problem(409,'n8n must validate the preserved proposal first');
  if(operation==='reject'){
   if(checked.compatible)throw new Problem(409,'A compatible proposal cannot be rejected as incompatible');
   round.status='rejected';recovery.phase='rejected';round.recheck=review;await checkpoint(d.id,'repairs',d.state.repairs);return {rejected:true};
  }
  if(!checked.compatible)throw new Problem(409,'An incompatible preserved proposal cannot be committed');
 }
 if(operation!=='commit')throw new Problem(409,'n8n selected an unnecessary recovery operation');
 recovery.phase='validated';round.mode=d.state.request?'edit':'generation';round.input=review.key;round.findings=review;round.binding=await repairBinding(d,review);
 round.contentKey=await repairContentKey(d);
 if(round.fidelity){
  const {input,hash,...qa}=round.fidelity;
  if(!round.plan||hash!==fingerprint(qa)||input!==await fidelityInput(d,round.plan,round.copy||d.state.copy))delete round.fidelity;
 }
 delete round.art;
 if(!review.issues.some((i:any)=>i.blocking)){round.status='checked';round.assemblyKey=key;round.recheck=review;recovery.execution='not-needed';}
 else {round.status=hasProposal?'directed':'pending';if(hasProposal)round.proposalKey=proposalKey(round);}
 await checkpoint(d.id,'repairs',d.state.repairs);return {committed:true};
}
export async function repairBinding(d:Detail,review:any){const key=await candidateKey(d.state.timeline,d);await assertReceipt(review,key);return fingerprint({candidate:key,review:review.receiptHash,scope:scope(d)});}
async function assertRound(d:Detail,round:any,review:any){
 assertEditRevision(d);await assertRun(d);
 if(round.status==='assembled'||round.status==='checked'){
  if(!round.assemblyKey||round.assemblyKey!==await candidateKey(d.state.timeline,d))throw new Problem(409,'Stale assembled repair dependencies; preserve receipt and recheck the current candidate');return;
 }
 let binding:string;
 if(round.contentKey){
  // Failed findings remain useful repair evidence when only reviewer code
  // changes. Passing export receipts still require the current reviewer key.
  await assertReceipt(review,round.input);
  if(review.pass||round.contentKey!==await repairContentKey(d))throw new Problem(409,'Stale repair content or media dependencies');
  binding=fingerprint({candidate:round.input,review:review.receiptHash,scope:scope(d)});
 }else binding=await repairBinding(d,review);
 if(round.mode!==(d.state.request?'edit':'generation')||round.input!==review?.key||round.binding!==binding)throw new Problem(409,'Stale repair evidence or plan dependencies; review current candidate before continuing this reserved round');
 if(round.status==='directed'&&round.proposalKey!==proposalKey(round))throw new Problem(409,'Stale directed repair proposal; consumed plan binding changed');
}
export async function artistInput(d:Detail,next:Plan,scene:Plan['scenes'][number],index:number,review:any,narration:Awaited<ReturnType<typeof voice>>|null,productionNotes:string[]=[]){
 const priorId=next.scenes[index-1]?.sceneId,followingId=next.scenes[index+1]?.sceneId;
 const neighbors=(review.shots||[]).filter((s:any)=>s.scene===priorId||s.scene===followingId);
 const neighborShots=[neighbors.filter((s:any)=>s.scene===priorId).at(-1),neighbors.find((s:any)=>s.scene===followingId)].filter(Boolean);
 const neighborFiles=neighborShots.map((s:any)=>s.file) as string[];
 const {images:allImages,evidence,request,visualIdentity,...shared}=briefFor(d);
 const sourcePhotos=await sourceImages(d.sources.filter(s=>s.id===scene.source).map(s=>visualSource(s,scene.sourcePage)));
 const ownShots=(review.shots||[]).filter((s:any)=>s.scene===scene.sceneId);
 const ownFrame=ownShots[Math.floor(ownShots.length*.65)];
 const ownFiles=ownFrame?[ownFrame.file]:[];
 const identity=next.visualIdentity||visualIdentity;
 const useStylePhotos=!identity;
 const board=useStylePhotos?d.state.designcontext?.board:undefined;
 const prior=useStylePhotos?d.state.priorpictures:undefined;
 const backgrounds=scene.backdrop?.svg||scene.backdrop?.media?await backdropPictures(d,[scene]):[];
 const roles=photoRoles(sourcePhotos.length,neighborFiles.length,board,prior?.length||0,ownFiles.length,backgrounds.length);
 const brief={...shared,currentSceneFrame:ownFrame?{frame:ownFrame.frame,scene:ownFrame.scene}:undefined,photoRoles:roles,visualIdentity:foregroundIdentity(identity),artDirection:next.artDirection,images:allImages.filter(s=>s.id===scene.source),...(productionNotes.length?{productionNotes}:{})};
 const data={brief,scene:{...foregroundScene(scene,narration),neighbors:neighborShots.map(({scene,frame}:any)=>({scene,frame}))},index,otherScenes:[next.scenes[index-1],next.scenes[index+1]].filter(Boolean).map(s=>({sceneId:s.sceneId,brief:s.visualBrief}))};
 const images=[...sourcePhotos,...ownFiles,...neighborFiles,...await designPictures(board,prior),...backgrounds.map(p=>p.file)];
 const key=fingerprint({data,images:await Promise.all(images.map(async file=>({file,hash:await evidenceFileIdentity(file)}))),skill:await agentSkill('scene',videoSubject(d)),guide:await motionDirection(),code:await codeIdentity(['src/services/agents/StoryboardAgent.ts','src/services/agents/cli.ts','src/services/agents/agentJson.ts']),model,executable:process.env.AGY_PATH||'agy'});
 return {data,images,key};
}
async function fidelityInput(d:Detail,next:Plan,copy:unknown){
 return sourceReviewInput({...briefFor(d),sources:d.sources},copy,directedPlan(next),await sourceImages(d.sources));
}
function visualStyle(plan:Plan){
 const v=plan.visualIdentity;
 return v?{material:v.material,lighting:v.lighting,layout:v.layout,environment:v.environment,motif:v.motif,palette:v.palette}:plan.artDirection;
}
export function repairSceneIds(d:Detail,round:any):string[]{
 if(!round.plan||!d.plan||d.state.request)return [];
 if(round.localVisual)return round.localVisual;
 const next:Plan=round.plan,styleChanged=fingerprint(visualStyle(d.plan!))!==fingerprint(visualStyle(next));
 return next.scenes.filter(scene=>{
  const old=d.plan!.scenes.find(s=>s.sceneId===scene.sceneId);
  return !old?.tsx||styleChanged||round.patchOnly?.includes(scene.sceneId)||old.line!==scene.line||fingerprint(artSpec(old))!==fingerprint(artSpec(scene));
 }).map(s=>s.sceneId!);
}
function canPatchForeground(issue:{scope?:string;component?:string;kind:string}){
 return !issue.scope&&!['wording','audio','background'].includes(issue.component||'')&&(['quality','timing','render'].includes(issue.kind)||(issue.kind==='text'&&issue.component==='foreground'));
}
function localVisualTargets(d:Detail,review:any):string[]|undefined{
 // A supplied ending belongs to assembly. Keep its finding in the review
 // and recheck it alongside repaired body scenes against the original asset.
 const ending=outroEvidence(d.state.timeline,d.channelProfile);
 const issues=review.issues.filter((issue:any)=>issue.blocking&&!(
  ending&&!ending.issues.length&&!issue.scope&&issue.kind==='quality'&&
  d.state.timeline.tracks.visual[issue.scene-1]?.scene===ending.visualScene));
 if(!issues.length||!issues.every(canPatchForeground))return;
 const targets:string[]=[];
 for(const issue of issues){
  const clip=d.state.timeline.tracks.visual[issue.scene-1];
  const scene=d.plan?.scenes.find(s=>s.sceneId===clip?.scene);
  if(!scene?.tsx||scene.tsx!==clip?.tsx||!scene.sceneId)return;
  targets.push(scene.sceneId);
 }
 return [...new Set(targets)];
}

function citedFrames(reason:string){return citedReviewFrames(reason);}
async function localVisualPacket(d:Detail,scene:Plan['scenes'][number],review:any){
 const index=d.state.timeline.tracks.visual.findIndex((clip:any)=>clip.scene===scene.sceneId);
 const clip=d.state.timeline.tracks.visual[index];
 const findings=review.issues.filter((issue:any)=>issue.blocking&&issue.scene===index+1);
 const shots=(review.shots||[]).filter((shot:any)=>shot.scene===scene.sceneId);
 const middle=shots[Math.floor(shots.length*.65)];
 const cited=findings.flatMap((issue:any)=>citedFrames(issue.reason)).filter((f:number)=>f>=clip.start&&f<clip.start+clip.duration);
 const extraDir=path.join(review.dir,'repair-'+fingerprint([scene.sceneId,cited]));
 if(cited.length)await mkdir(extraDir,{recursive:true});
 const exact=cited.length?await focusPictures(d.state.timeline,review.file,extraDir,cited,shots):[];
 const evidence=[...new Set([...exact,shots[0],middle,shots.at(-1)].filter(Boolean))];
 const images=evidence.map(shot=>shot.file as string);
 const data={scenePatch:true,scene:scene.sceneId,tsx:clip.tsx,findings,
  ...(clip.backdrop?.svg?{backdropSvg:clip.backdrop.svg.slice(0,4000)}:{}),
  frames:evidence.map(shot=>({absolute:shot.frame,local:shot.frame-clip.start})),
  timing:{start:clip.start,duration:clip.duration,speechFrames:clip.speechFrames,...mixedSceneTiming(clip,d.state.timeline.tracks.music)},
  approved:{line:scene.line,screenText:scene.screenText}};
 return {data,images,input:fingerprint({data,model,images:await Promise.all(images.map(evidenceFileIdentity))})};
}

export async function ensureDelivery(d:Detail,round:any,review:any,next:Plan,copy:any,operation:'review'|'repair'):Promise<boolean>{
 const policy='pre-art-delivery-v4-role-scope';
 if(round.deliveryPolicy!==policy){
  if(round.delivery)round.deliveryHistory=[...(round.deliveryHistory||[]),{policy:round.deliveryPolicy||'pre-art-delivery-v1',corrections:round.deliveryCorrections||0,review:round.delivery}];
  round.deliveryPolicy=policy;round.deliveryCorrections=0;delete round.delivery;
 }
 const changedIds=new Set(next.scenes.flatMap(scene=>{
  const old=d.plan!.scenes.find(s=>s.sceneId===scene.sceneId);
  return !old||old.line!==scene.line||fingerprint(old.screenText)!==fingerprint(scene.screenText)||old.durationSeconds!==scene.durationSeconds?[scene.sceneId]:[];
 }));
 const structureChanged=fingerprint(next.scenes.map(s=>s.sceneId))!==fingerprint(d.plan!.scenes.map(s=>s.sceneId));
 if(next.visualIdentity&&(changedIds.size||structureChanged)){
  const approved=round.fidelity?.pass&&!round.fidelity.issues?.length;
  const scenes=await Promise.all(next.scenes.map(async s=>{
   const segment=approved&&s.line.trim()?await voice(s.line,d.brand):undefined;
   return {sceneId:s.sceneId,line:s.line,screenText:s.screenText,visualBrief:s.visualBrief,
    minimumVisualSeconds:s.durationSeconds,seconds:segment?sceneFrames(segment.frames,s.durationSeconds)/30:s.durationSeconds,
    narrationSeconds:segment?segment.frames/30:undefined,timingBasis:segment?'synthesized-audio':'planning-hint'};
  }));
  const {evidence:_e,images:_i,visualIdentity:_v,artDirection:_a,settings:_s,...clientBrief}=briefFor(d);
  if(approved&&d.channelProfile?.outro){
   const ending=await voice(d.channelProfile.outro.narration,d.brand);
   Object.assign(clientBrief,{deliveryTiming:{bodySeconds:scenes.reduce((n,s)=>n+(s.seconds||0),0),endingSeconds:outroFrames(d.channelProfile.outro.frames,ending.frames)/30}});
  }
  const deliveryKey=fingerprint({scenes,brief:clientBrief,model,policy});
  if(round.delivery?.key!==deliveryKey){
   const outline=scenes.map((s,i)=>({sceneId:s.sceneId!,position:i+1,heading:s.screenText?.[0]||'',summary:s.line.slice(0,160)}));
   const targets=structureChanged?scenes:scenes.filter(s=>changedIds.has(s.sceneId));
   const finding=await designOverlap(next.visualIdentity,[],clientBrief,[],{scenes:targets,copy:undefined,scope:{outline,previousIssues:round.delivery?.finding?.storyIssues||[]}});
   round.delivery={key:deliveryKey,finding};await checkpoint(d.id,'repairs',d.state.repairs);
  }
  round.productionNotes=Object.fromEntries(next.scenes.map(scene=>[scene.sceneId,
   structureChanged||changedIds.has(scene.sceneId)?(round.delivery.finding?.productionNotes||[]).filter((note:any)=>note.sceneId===scene.sceneId).map((note:any)=>note.reason):round.productionNotes?.[scene.sceneId!]||d.state.productionnotes?.[scene.sceneId!]||[]]));
  await checkpoint(d.id,'repairs',d.state.repairs);
  const issues=round.delivery.finding?.storyIssues||[];
  if(issues.length){
   if(operation==='review')return true;
   if(Number(round.deliveryCorrections||0)>=2){
    await checkpoint(d.id,'stopreason','review-needed');
    throw new CutNeedsAttention('Kịch bản chưa đúng mức độ chi tiết hoặc nhịp yêu cầu. Đã dừng trước khi vẽ cảnh để tránh tốn quota.');
   }
   const sourcePassages=repairExcerpts(d,issues.flatMap((i:any)=>next.scenes.filter(s=>s.sceneId===i.sceneId).flatMap(s=>[s.line,...s.screenText||[]])),issues);
   let revisedPlan:Plan;
   if(issues.some((i:any)=>i.scope==='whole-story')){
    const {facts:_facts,captions:_captions,caption:_caption,...current}=directedPlan(next);
    const revised=await reviseDirection({...clientBrief,sourcePassages},{...current,copy},{issues},[],{preserveCopy:true});
    const {copy:_copy,...story}=revised;
    const ids=story.scenes.map((s,i)=>s.sceneId||'delivery-'+round.number+'-'+i);
    if(new Set(ids).size!==ids.length)throw Error('Director returned duplicate scene IDs');
    revisedPlan={...next,...story,visualIdentity:next.visualIdentity,musicMood:next.musicMood,caption:next.caption,captions:next.captions,scenes:story.scenes.map((s,i)=>({...s,sceneId:ids[i]}))};
   }else{
    const ids=new Set<string>(issues.map((i:any)=>i.sceneId));
    const edits=await reviseSceneFields(next.scenes.filter(s=>s.sceneId&&ids.has(s.sceneId)).map(spec),issues.map((i:any)=>({...i,kind:'timing',component:'timing'})),
     {...clientBrief,sourcePassages,sceneTiming:scenes.filter(s=>s.sceneId&&ids.has(s.sceneId))},[]);
    if(edits.some(e=>Object.keys(e.fields).some(k=>!['line','screenText','visualBrief','durationSeconds','sounds'].includes(k))))throw Error('Delivery repair changed unrelated scene artwork');
    revisedPlan={...next,scenes:next.scenes.map(s=>({...s,...edits.find(e=>e.sceneId===s.sceneId)?.fields}))};
   }
   await assertRound(d,round,review);
   if(round.fidelity)round.sourceBase={story:directedPlan(next),copy,review:round.fidelity};
   round.sourceCorrectionHistory=[...(round.sourceCorrectionHistory||[]),{count:round.sourceCorrections||0,plan:fingerprint(directedPlan(next))}];
   round.plan=revisedPlan;
   round.sourceCorrections=0;round.deliveryCorrections=Number(round.deliveryCorrections||0)+1;
   delete round.fidelity;round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);
   return true;
  }
 }
 return false;
}

export type PlanRepairOperation='direction'|'caption'|'fidelity'|'source-repair'|'delivery-review'|'delivery-repair'|'scene-art'|'scene-audit'|'scene-text'|'assemble';
export async function repairPlan(d:Detail,round:any,review:any,operation:PlanRepairOperation,sceneId?:string){
 if(d.state.request)throw new Problem(409,'Generation plan repair cannot replace a chat-edit timeline');
 await assertRound(d,round,review);
 // Assembly is a durable boundary. Its diff describes the preceding candidate;
 // comparing it to the already committed plan would erase that evidence.
 if(round.status==='assembled'||round.status==='checked')return true;
 let next:Plan=round.plan;
 if(operation==='direction'){
 if(!next){
  const targets=localVisualTargets(d,review);
  if(targets){
   next=structuredClone(d.plan!);
   Object.assign(round,{plan:next,copy:d.state.copy,localVisual:targets,status:'directed'});
   round.proposalKey=proposalKey(round);
   await checkpoint(d.id,'repairs',d.state.repairs);
  }
 }
 if(!next){
  const blockers=review.issues.filter((issue:any)=>issue.blocking);
  const localArt=blockers.some((i:any)=>i.scope==='whole-cut')?[]:d.plan!.scenes.filter(scene=>{
   const index=d.state.timeline.tracks.visual.findIndex((c:any)=>c.scene===scene.sceneId);
   const items=blockers.filter((i:any)=>!i.scope&&i.scene===index+1);
   return scene.tsx&&items.length&&items.every(canPatchForeground)&&scene.tsx===d.state.timeline.tracks.visual[index].tsx;
  }).map(scene=>scene.sceneId);
  round.patchOnly=localArt;
  const directionIssues=blockers.filter((i:any)=>i.scope||!localArt.includes(d.state.timeline.tracks.visual[i.scene-1]?.scene));
  const targetIndices=[...new Set<number>(directionIssues.filter((i:any)=>i.scope!=='caption').map((i:any)=>i.scene-1))];
  const targetPhotos=targetIndices.flatMap(i=>{
   const scene=d.state.timeline.tracks.visual[i]?.scene;
   const shots=(review.shots||[]).filter((s:any)=>s.scene===scene);
   const shot=shots[Math.floor(shots.length*.65)];return shot?[shot.file]:[];
  });
  const targetIds=targetIndices.map(i=>d.state.timeline.tracks.visual[i]?.scene);
  const targets=targetIds.map(id=>d.plan!.scenes.find(scene=>scene.sceneId===id));
  if(blockers.length&&!blockers.some((issue:any)=>issue.scope==='whole-cut')){
   if(targets.some(scene=>!scene?.sceneId))throw Error('Kiểm duyệt báo lỗi ở đoạn không thuộc kịch bản Gemini. Đã giữ bản dựng để kiểm tra đoạn đó.');
   const {designNote,visualIdentity}=briefFor(d);
   const excerpts=repairExcerpts(d,targets.flatMap(scene=>[scene!.line,...scene!.screenText||[]]),directionIssues);
   const sceneIssues=directionIssues.filter((i:any)=>i.scope!=='caption').map((issue:any)=>({...issue,sceneId:d.state.timeline.tracks.visual[issue.scene-1]?.scene}));
   const edits=targets.length?await reviseSceneFields(targets.map(scene=>{const {backdrop,...fields}=spec(scene!);return fields;}),sceneIssues,
    {videoSubject:videoSubject(d),designNote,sourcePassages:excerpts,visualIdentity,photoScenes:targetIds,mix:targetIndices.filter(i=>sceneIssues.some((issue:any)=>issue.scene===i+1&&issue.component==='audio')).map(i=>({sceneId:d.state.timeline.tracks.visual[i].scene,...mixedSceneTiming(d.state.timeline.tracks.visual[i],d.state.timeline.tracks.music)}))},targetPhotos):[];
   next={...d.plan!,scenes:d.plan!.scenes.map(scene=>{
    const edit=edits.find(item=>item.sceneId===scene.sceneId);
    if(!edit)return {...scene};
    const related=sceneIssues.filter((i:any)=>i.sceneId===scene.sceneId);
    const wordingOnly=!!scene.tsx&&related.length>0&&related.every((i:any)=>(i.kind==='facts'||i.kind==='text'||i.component==='wording')&&i.component!=='background'&&i.component!=='foreground'&&i.component!=='timing'&&!/biểu đồ|sơ đồ|chart|diagram|thanh đo|progress bar/iu.test(i.reason||''))&&(edit.fields.line!==undefined||edit.fields.screenText!==undefined);
    if(!wordingOnly)return {...scene,...edit.fields};
    const {visualBrief:_vb,backdrop:_bd,background:_bg,...wordingFields}=edit.fields;
    return {...scene,...wordingFields};
   })};
   round.copy=d.state.copy;
   const captionIssues=blockers.filter((issue:any)=>issue.scope==='caption');
   if(!localArt.length&&!captionIssues.length&&fingerprint(next)===fingerprint(d.plan))throw Error('Gemini chưa sửa nội dung trong cảnh bị báo');
  }else{
   const findings={issues:blockers,coverage:review.coverage,uncertainty:review.uncertainty};
   const proposal=await reviseDirection({...briefFor(d),repairPhotoScenes:targetIds},{...directedPlan(d.plan!),copy:d.state.copy,preparedRepairEvidence:(await preparedRepair(d)).data},findings,targetPhotos);
   const ids=proposal.scenes.map((s,i)=>s.sceneId||'repair-'+round.number+'-'+i);if(new Set(ids).size!==ids.length)throw Error('Director returned duplicate scene IDs');
   next={...d.plan!,...proposal,scenes:proposal.scenes.map((s,i)=>({...s,sceneId:ids[i]})),caption:proposal.copy.captions[d.channel]};
   round.copy=proposal.copy;
  }
  await assertRound(d,round,review);
  round.plan=next;round.status='directed';round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);
 }
 return {directed:true};
 }
 if(!next)throw Error('n8n must direct this repair first');
 if(operation==='caption'){
  const issues=review.issues.filter((issue:any)=>issue.blocking&&issue.scope==='caption');
  if(issues.length){
   next.caption=await repairCaption(d,d.state.caption??next.caption,issues);
   next.captions={...round.copy?.captions,...next.captions,[d.channel]:next.caption};
   round.copy={...round.copy,captions:next.captions};round.plan=next;
   round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);
  }
  return {repaired:true};
 }
 const copy={...(round.copy||d.state.copy),captions:{...(round.copy||d.state.copy)?.captions,[d.channel]:next.caption}};
 const fidelityKey=await fidelityInput(d,next,copy);let qa=round.fidelity;
 if(qa){const {input,hash,...result}=qa;if(input!==fidelityKey||hash!==fingerprint(result))throw new Problem(409,'Stale source-fidelity recheck; consumed plan/evidence changed');qa=result;}
 else if(operation==='fidelity'){
  if(d.state.review?.pass&&!d.state.review.issues?.length&&d.state.reviewinput?.input===fidelityKey&&d.state.reviewinput.hash===fingerprint(d.state.review)){
   qa=d.state.review;await logEvent(d.id,'Dùng lại','Kiểm tra nguồn · Lời đọc, chữ, caption và bytes tư liệu vẫn khớp');
  }else{
   const blockers=review.issues.filter((i:any)=>i.blocking),hasGlobal=blockers.some((i:any)=>i.scope==='whole-cut');
   const previous=d.state.review;
   const valid=previous?.checks&&d.state.reviewinput?.hash===fingerprint(previous)&&d.state.reviewinput.input===await fidelityInput(d,d.plan!,d.state.copy);
   const wordingBlockers=blockers.filter((i:any)=>{
    if(i.scope==='caption')return d.plan!.caption!==next.caption||['facts','text'].includes(i.kind);
    const id=d.state.timeline.tracks.visual[i.scene-1]?.scene;
    const before=d.plan!.scenes.find(s=>s.sceneId===id),after=next.scenes.find(s=>s.sceneId===id);
    const changed=!before||!after||before.line!==after.line||fingerprint(before.screenText||[])!==fingerprint(after.screenText||[]);
    return changed||['facts','text'].includes(i.kind);
   });
   const claims=wordingBlockers.flatMap((i:any)=>{
    if(i.scope==='caption')return [d.plan!.caption,next.caption];
    const id=d.state.timeline.tracks.visual[i.scene-1]?.scene;
    return [d.plan!,next].flatMap(plan=>plan.scenes.filter(scene=>scene.sceneId===id).flatMap(scene=>[scene.line,...scene.screenText||[]]));
   });
   const base=round.sourceBase;
   if(base){
    const {input,hash,...checked}=base.review;
    if(hash!==fingerprint(checked)||input!==await fidelityInput(d,base.story,base.copy))throw new Problem(409,'Stale source correction evidence');
   }
   const focus=base?{copy:base.copy,story:base.story,review:base.review,claims:[],findings:base.review.issues.map((i:any)=>i.reason.slice(-900))}:
    hasGlobal?undefined:{copy:d.state.copy,story:directedPlan(d.plan!),review:valid?previous:{},claims,findings:wordingBlockers.map((i:any)=>i.reason)};
   qa=await activity('Gemini đang kiểm tra nguồn của kịch bản sửa',80,async()=>QACriticAgent({...briefFor(d),sources:d.sources},copy,directedPlan(next),focus?[]:await sourceImages(d.sources),focus));
  }
  await assertRound(d,round,review);
  if(fidelityKey!==await fidelityInput(await detail(d.id),next,copy))throw new Problem(409,'Đầu vào kiểm tra nguồn đã thay đổi trong lúc xử lý');
  round.fidelity={...qa,input:fidelityKey,hash:fingerprint(qa)};await checkpoint(d.id,'repairs',d.state.repairs);
 }
 if(!qa)throw Error('n8n must check repair source fidelity first');
 await assertRun(d);
 if(operation==='fidelity')return {pass:qa.pass&&!qa.issues.length,issues:qa.issues};
 if(!qa.pass||qa.issues.length){
  if(operation!=='source-repair')throw Error('Repair source QA has not passed');
  round.recheck=qa;
  if(Number(round.sourceCorrections||0)>=2){
   round.status='rejected';await checkpoint(d.id,'repairs',d.state.repairs);await checkpoint(d.id,'stopreason','review-needed');
   throw new CutNeedsAttention('Kịch bản sửa còn lỗi nguồn sau hai lượt vá cục bộ. Đã giữ đề xuất và kết quả QA; không viết lại toàn bộ.');
  }
  const revised=await repairSourceWording(d,next,qa,copy);
  await assertRound(d,round,review);
  const {copy:revisedCopy,...story}=revised;
  round.sourceBase={story:directedPlan(next),copy,review:round.fidelity};
  round.sourceCorrections=Number(round.sourceCorrections||0)+1;
  round.plan={...story,captions:revisedCopy.captions,caption:revisedCopy.captions[d.channel]};
  round.copy=revisedCopy;delete round.fidelity;
  round.status='directed';round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);
  return {repaired:true};
 }
 if(operation==='source-repair')throw Error('No source finding to repair');
 if(operation==='delivery-review'||operation==='delivery-repair')return {pass:!await ensureDelivery(d,round,review,next,copy,operation==='delivery-review'?'review':'repair'),corrections:round.deliveryCorrections||0};
 const changes:any[]=[];
 validateArtAssets(d,next.scenes);
 const beforeOrder=d.plan!.scenes.map(s=>s.sceneId),afterOrder=next.scenes.map(s=>s.sceneId);
 if(fingerprint(beforeOrder)!==fingerprint(afterOrder))changes.push({operation:'structure',story:true,before:beforeOrder,after:afterOrder,added:afterOrder.filter(id=>!beforeOrder.includes(id)),removed:beforeOrder.filter(id=>!afterOrder.includes(id))});
 const assigned=sceneId?next.scenes.find(s=>s.sceneId===sceneId):undefined;
 const assignedIds=new Set(repairSceneIds(d,round));
 const sceneKey=(id:string)=>'repairscene'+round.number+fingerprint(id).slice(0,24);
 round.art=Object.fromEntries(Object.entries(round.art||{}).filter(([id])=>assignedIds.has(id)));
 for(const scene of next.scenes){if(!assignedIds.has(scene.sceneId!))continue;const saved=d.state[sceneKey(scene.sceneId!)];if(saved?.proposal===round.proposalKey)round.art[scene.sceneId!]=saved;}
 const persist=async()=>{
  if(!assigned)throw Error('A scene assignment is required');
  const saved=round.art[assigned.sceneId!];
  if(saved)await checkpoint(d.id,sceneKey(assigned.sceneId!),{...saved,proposal:round.proposalKey});
 };
 const processScene=async(i:number)=>{
  const scene=next.scenes[i];
  const old=d.plan!.scenes.find(s=>s.sceneId===scene.sceneId);
  if(round.localVisual&&!round.localVisual.includes(scene.sceneId))return;
  if(operation!=='scene-art'&&!round.art?.[scene.sceneId!])throw Error('n8n must produce repair artwork before content QA');
  if(round.localVisual||round.patchOnly?.includes(scene.sceneId)){
   const {input,data,images}=await localVisualPacket(d,old!,review);
   round.art??={};
   let saved=round.art[scene.sceneId!];
   if(saved&&(saved.input!==input||saved.hash!==fingerprint(saved.tsx)))throw new Problem(409,'Stale local scene patch');
   const clip=d.state.timeline.tracks.visual.find((c:typeof d.state.timeline.tracks.visual[number])=>c.scene===scene.sceneId)!;
   if(!saved){
    const fixed=fixInlineSpacing(old!,data.findings);
    if(fixed){
     await compileScene(fixed);
     saved={input,tsx:fixed,hash:fingerprint(fixed),method:'inline-spacing'};
    }
    let correction='';
    if(!saved){
     const patch=await activity('Gemini đang vá đúng cảnh '+scene.sceneId,88,()=>ask(localPatchSchema,
      'Patch only the verified visual or timing defect in this scene. For an exact filename or identifier broken by visual spacing, render the whole identifier as one contiguous text run with no internal gaps or padding, retaining highlights outside that run. Return small unique exact search/replace edits, preserving approved text, narration, background, unrelated artwork and all unaffected animation. If backdropSvg is supplied, position foreground titles and cards clear of those background SVG shapes. The frame numbers are decoded evidence; use the local frame values for scene timing. For legibility keep the focal wording visible long enough to read. When a requested label conflicts with approved.screenText, redesign the empty container or connection using the approved words and symbols. Keep the existing TSX module. Use frame-driven layout, inline text and CSS sizing. Preserve independent scene rendering; avoid introducing browser measurement hooks, timers or global inputs. '+correction,data,images,undefined,{effort:'high'}));
     try{
      let tsx=patchScene(old!.tsx!,patch.replacements);
      if(tsx===old!.tsx)throw Error('The patch made no change');
      const code=await compileScene(tsx);
      if(patch.frameOnlyAlternative&&!requiresFullRender(clip)&&requiresFullRender({...clip,code})){
       try{
        const alt=patchScene(old!.tsx!,patch.frameOnlyAlternative);
        if(alt!==old!.tsx&&!requiresFullRender({...clip,code:await compileScene(alt)}))tsx=alt;
       }catch{/* The primary patch already compiled; visual QA verifies the selected candidate. */}
      }
      saved={input,tsx,hash:fingerprint(tsx)};
     }catch(error){throw error;}
    }
    await assertRound(d,round,review);
    round.art[scene.sceneId!]=saved;
    await persist();
   }
   scene.tsx=saved.tsx;
   if(operation==='scene-audit'&&saved.audit?.key!==contentKey(scene,sceneContentContext(d,scene))){
    saved.audit=await checkSceneContent(scene,sceneContentContext(d,scene));await persist();
   }
   if(operation==='scene-text'){
    if(!saved.audit||saved.audit.pass)throw Error('No scene content finding to repair');
    const patch=await ask(scenePatchSchema,await agentSkill('scene',videoSubject(d))+'\nResolve both the original visual findings and the wording errors in this one scene. Preserve approved labels, narration and the existing module. Remove or redesign an orphan card and its connectors when its label is unauthorized. Return exact replacements against the supplied current TSX.',{...data,tsx:scene.tsx,wordingErrors:saved.audit.issues},images,[],{effort:'high'});
    scene.tsx=patchScene(scene.tsx!,patch.replacements);
    await compileScene(scene.tsx);saved.tsx=scene.tsx;saved.hash=fingerprint(scene.tsx);delete saved.audit;saved.corrections=Number(saved.corrections||0)+1;await persist();
   }
   changes.push({scene:scene.sceneId,operation:'patch',art:true});
   return;
  }
  const geometry=(s:Plan['scenes'][number])=>{const {screenText,...rest}=artSpec(s);return rest;};
  const repaint=!old||!old.tsx||fingerprint(visualStyle(d.plan!))!==fingerprint(visualStyle(next))||fingerprint(geometry(old))!==fingerprint(geometry(scene));
  const followingId=next.scenes[i+1]?.sceneId;
  const cache=round.art?.[scene.sceneId!];
  let input:string|undefined;
  if(repaint){
   const narration=scene.line.trim()?await voice(scene.line,d.brand):null;
   const productionNotes=round.productionNotes?.[scene.sceneId!]||d.state.productionnotes?.[scene.sceneId!]||[];
   const packet=await artistInput(d,next,scene,i,review,narration,productionNotes);input=packet.key;
   if(cache){if(cache.input!==input||cache.hash!==fingerprint(cache.tsx))throw new Problem(409,'Stale scene-art input or bytes; source/neighbor/brief dependencies changed');scene.tsx=cache.tsx;}
   else {const painted=await paintScene(packet.data.brief,packet.data.scene,i,packet.data.otherScenes,packet.images);await assertRound(d,round,review);if((await artistInput(d,next,scene,i,review,narration,productionNotes)).key!==input)throw new Problem(409,'Stale artist packet changed while painting');scene.tsx=painted.tsx;await compileScene(scene.tsx);round.art??={};round.art[scene.sceneId!]={input,tsx:scene.tsx,hash:fingerprint(scene.tsx)};await persist();}
  }else if(old.screenText?.join('\n')!==scene.screenText?.join('\n')||old.line!==scene.line){
   input=fingerprint({wordingPatch:true,previous:{tsx:old.tsx,line:old.line,screenText:old.screenText},next:{line:scene.line,screenText:scene.screenText},model,
    code:await codeIdentity(['src/services/sceneCorrection.ts'])});
   if(cache){
    if(cache.input!==input||cache.hash!==fingerprint(cache.tsx))throw new Problem(409,'Stale wording patch');
    scene.tsx=cache.tsx;
   }else{
    scene.tsx=await updateApprovedWording(old,scene);
    await assertRound(d,round,review);
    round.art??={};round.art[scene.sceneId!]={input,tsx:scene.tsx,hash:fingerprint(scene.tsx)};
    await persist();
   }
  }else scene.tsx=old.tsx;
  round.art??={};
  const saved=round.art[scene.sceneId!]??={input,tsx:scene.tsx,hash:fingerprint(scene.tsx)};
  if(operation==='scene-audit'&&saved.audit?.key!==contentKey(scene,sceneContentContext(d,scene)))saved.audit=await checkSceneContent(scene,sceneContentContext(d,scene));
  if(operation==='scene-text'){
   if(!saved.audit||saved.audit.pass)throw Error('No scene content finding to repair');
   scene.tsx=await correctSceneText(scene,saved.audit.issues,sceneContentContext(d,scene));await compileScene(scene.tsx);
   saved.tsx=scene.tsx;saved.hash=fingerprint(scene.tsx);delete saved.audit;saved.corrections=Number(saved.corrections||0)+1;
  }
  await persist();
  if(!old||fingerprint(spec(old))!==fingerprint(spec(scene))||old.tsx!==scene.tsx)changes.push({scene:scene.sceneId,story:old?.line!==scene.line,art:repaint,timing:old?.line!==scene.line||old?.durationSeconds!==scene.durationSeconds,recheckContinuation:followingId});
 };
 if(operation.startsWith('scene-')){
  if(!assigned||!assignedIds.has(assigned.sceneId!))throw Error('Unknown or unaffected assigned repair scene');
  await processScene(next.scenes.indexOf(assigned));
  const saved=round.art[assigned.sceneId!];
  return {sceneId,pass:saved?.audit?.pass===true,issues:saved?.audit?.issues||[],corrections:saved?.corrections||0};
 }
 if(operation!=='assemble')throw Error('Unknown repair task');
 for(const scene of next.scenes){
  const old=d.plan!.scenes.find(s=>s.sceneId===scene.sceneId);
  if(assignedIds.has(scene.sceneId!)){
   const saved=round.art[scene.sceneId!];
   if(!saved||saved.hash!==fingerprint(saved.tsx)||!saved.audit?.pass||saved.audit.key!==contentKey({...scene,tsx:saved.tsx},sceneContentContext(d,{...scene,tsx:saved.tsx})))throw Error('Repair scene has not passed QA: '+scene.sceneId);
   scene.tsx=saved.tsx;
  }else scene.tsx=old?.tsx;
  if(!old||fingerprint(old)!==fingerprint(scene))changes.push({scene:scene.sceneId,operation:round.localVisual||round.patchOnly?.includes(scene.sceneId)?'patch':undefined,art:old?.tsx!==scene.tsx,story:old?.line!==scene.line,timing:old?.durationSeconds!==scene.durationSeconds});
 }
 changes.sort((a,b)=>next.scenes.findIndex(s=>s.sceneId===a.scene)-next.scenes.findIndex(s=>s.sceneId===b.scene));
 round.changes=changes;round.plan=next;
 let timeline:TimelineState;
 const codeOnlyIds=round.localVisual??(round.patchOnly?.length&&changes.every(change=>change.operation==='patch')?round.patchOnly:undefined);
 if(codeOnlyIds){
  timeline=structuredClone(d.state.timeline);
  for(const clip of timeline.tracks.visual){
   if(!codeOnlyIds.includes(clip.scene))continue;
   const tsx=next.scenes.find(scene=>scene.sceneId===clip.scene)!.tsx!;
   Object.assign(clip,{tsx,code:await compileScene(tsx)});
  }
  timeline=validate(timeline,d);
 }else if(!review.issues.some((issue:any)=>issue.blocking&&issue.scope==='whole-cut')&&
   fingerprint(beforeOrder)===fingerprint(afterOrder)&&next.musicMood===d.plan!.musicMood&&
   beforeOrder.every(id=>id&&d.state.timeline.tracks.visual.some((clip:any)=>clip.scene===id))){
  timeline=validate(await repairSceneMedia(d.state.timeline,d.plan!,next,d.sources,d.brand),d);
 }else timeline=validate(await video(d.brand,d.channel,d.template,next,d.sources,async()=>{},d.channelProfile),d);
 await assertRound(d,round,review);round.status='assembled';
 // Commit plan, timeline, history and caption in one DB write so retries cannot
 // observe a new story paired with the preceding candidate's media.
 const nextState={...d.state,timeline,caption:next.caption,repairs:d.state.repairs,copy:round.copy??d.state.copy??null,story:{visualIdentity:next.visualIdentity,artDirection:next.artDirection,musicMood:next.musicMood,scenes:next.scenes.map(spec)},review:qa,reviewinput:{input:fidelityKey,hash:fingerprint(qa)},productionnotes:round.productionNotes||d.state.productionnotes||{}};
 const nextDetail={...d,plan:next,state:nextState};const keys={...d.state.stepkeys};for(const stage of ['qa','art','media'])keys[stage]=await stepKey(nextDetail,stage);
 round.assemblyKey=await candidateKey(timeline,nextDetail);
 bindCutScope(d,round,timeline,next.caption);
 await assertRun(d);
 const [committed]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs SET plan=?,state=JSON_SET(state,'$.timeline',CAST(? AS JSON),'$.caption',?,'$.repairs',CAST(? AS JSON),'$.copy',CAST(? AS JSON),'$.story',CAST(? AS JSON),'$.review',CAST(? AS JSON),'$.reviewinput',CAST(? AS JSON),'$.stepkeys',CAST(? AS JSON),'$.productionnotes',CAST(? AS JSON)) WHERE draft_id=? AND JSON_UNQUOTE(JSON_EXTRACT(state,'$.run'))=? AND COALESCE(state->>'$.dispatchrun','')=?",[JSON.stringify(next),JSON.stringify(timeline),next.caption,JSON.stringify(d.state.repairs),JSON.stringify(nextState.copy??null),JSON.stringify(nextState.story),JSON.stringify(qa),JSON.stringify(nextState.reviewinput),JSON.stringify(keys),JSON.stringify(nextState.productionnotes),d.id,d.state.run,jobDispatch()||d.state.dispatchrun||'']);
 if(!committed.affectedRows)throw new Problem(409,'Stale repair commit belongs to an earlier run');
 await logEvent(d.id,'Product Director','Vòng '+round.number+': '+changes.map(c=>c.scene+': '+[c.story?'story':'',c.art?'art':'',c.timing?'timing':''].filter(Boolean).join('/')).join(' · '));
 return true;
}

export async function repairRenderFailure(d:Detail,error:RangeRenderError,operation:'propose'|'audit'|'apply'){
 await assertRun(d);
 if(error.scenes.length!==1)throw error;
 const sceneId=error.scenes[0],clip=d.state.timeline.tracks.visual.find((c:any)=>c.scene===sceneId);
 if(!clip?.tsx||!clip.code)throw error;
 const sourceHash=fingerprint(clip.tsx),binding=await runtimeRecoveryKey(d);
 const attempts=d.state.renderrepairs||[];
 let attempt=attempts.find((a:any)=>a.scene===sceneId&&a.before===sourceHash&&a.binding===binding&&['pending','proposed'].includes(a.status));
 if(!attempt){
  if(operation!=='propose')throw Error('n8n must reserve the runtime proposal first');
  if(attempts.filter((a:any)=>a.scene===sceneId).length>=2){await checkpoint(d.id,'stopreason','runtime-repair-exhaustion');throw Error('Cảnh vẫn chưa chạy được sau hai lượt sửa. Cần đổi yêu cầu hoặc kiểm tra mã cảnh trước khi dựng tiếp.');}
  attempt={scene:sceneId,before:sourceHash,binding,error:error.message,status:'pending',at:new Date().toISOString()};
  attempts.push(attempt);
  await checkpoint(d.id,'renderrepairs',attempts);
 }
 await checkpoint(d.id,'renderfailure',{timeline:fingerprint(d.state.timeline),binding,scene:sceneId,message:error.message});
 if(!attempt.patch){
  if(operation!=='propose')throw Error('n8n must produce the runtime patch first');
  let contractError='';
  try{await compileScene(clip.tsx);}catch(error){contractError=(error as Error).message;}
  const patch=await activity('Gemini đang sửa lỗi chạy cảnh '+sceneId,79,async()=>ask(
   scenePatchSchema,
   await agentSkill('scene',videoSubject(d))+'\nRead the supplied scene TSX, then return the JSON patch directly. Fix the actual runtime error using small unique exact search/replace edits. Keep all visible wording, imagery, layout, animation intent and timing. Verify numeric values used by interpolate: cueFrame returns a number, resolveCue returns a cue object or undefined. Use the runtime props contract. Correct code only. Return a minimal patch, not a rewritten scene.',
   {previousAttempts:attempts.filter((a:any)=>a.scene===sceneId&&a.status==='rejected').map((a:any)=>({reason:a.reason,patch:a.patch})),tsx:clip.tsx,contractError,error:error.message,scene:sceneId,range:[error.from,error.to],runtimeProps:{durationInFrames:clip.duration,sceneDurationInFrames:clip.duration,speechDurationInFrames:clip.speechFrames,cueCount:clip.cues?.length,cueSamples:clip.cues?.slice(0,3),narration:clip.text}},undefined,undefined,{effort:'high'}));
  await assertRun(d);
  attempt.patch=patch.replacements;attempt.status='proposed';
  await checkpoint(d.id,'renderrepairs',attempts);
 }
 if(operation==='propose')return {proposed:true};
 let tsx:string,code:string;
 try{tsx=patchScene(clip.tsx,attempt.patch);code=await compileScene(tsx);}
 catch(error){attempt.status='rejected';attempt.reason=(error as Error).message;await checkpoint(d.id,'renderrepairs',attempts);return {pass:false,reason:attempt.reason};}
 const planned=d.plan?.scenes.find(s=>s.sceneId===sceneId);
 if(!planned)throw Error('Không có cảnh đã duyệt tương ứng để kiểm tra bản sửa runtime');
 const key=contentKey({...planned,tsx},sceneContentContext(d,{...planned,tsx}));
 if(operation==='audit'){
  const audit=attempt.audit?.key===key?attempt.audit:await checkSceneContent({...planned,tsx},sceneContentContext(d,{...planned,tsx}));
  attempt.audit={...audit,key};
  if(!audit.pass){attempt.status='rejected';attempt.reason=audit.issues.join(' · ');}
  await checkpoint(d.id,'renderrepairs',attempts);return {pass:audit.pass,reason:attempt.reason};
 }
 if(!attempt.audit?.pass||attempt.audit.key!==key)throw Error('n8n must pass runtime content QA before applying the patch');
 const current=await detail(d.id);await assertRun(d);
 if(await runtimeRecoveryKey(current)!==binding)throw new Problem(409,'Đầu vào đổi trong lúc sửa runtime');
 const target=current.state.timeline.tracks.visual.find((c:any)=>c.scene===sceneId);
 Object.assign(target,{tsx,code});current.plan!.scenes.find(s=>s.sceneId===sceneId)!.tsx=tsx;
 current.state.renderfailure={timeline:fingerprint(current.state.timeline),binding:await runtimeRecoveryKey(current),scene:sceneId,message:error.message};
 Object.assign(attempt,{status:'applied',after:fingerprint(tsx)});
 const keys={...current.state.stepkeys};for(const stage of ['art','media'])keys[stage]=await stepKey(current,stage);
 const [saved]=await db.query<import('mysql2').ResultSetHeader>(
  "UPDATE jobs SET plan=?,state=JSON_SET(state,'$.timeline',CAST(? AS JSON),'$.renderfailure',CAST(? AS JSON),'$.renderrepairs',CAST(? AS JSON),'$.stepkeys',CAST(? AS JSON)) WHERE draft_id=? AND state->>'$.run'=? AND COALESCE(state->>'$.dispatchrun','')=?",
  [JSON.stringify(current.plan),JSON.stringify(current.state.timeline),JSON.stringify(current.state.renderfailure),JSON.stringify(attempts),JSON.stringify(keys),d.id,d.state.run,jobDispatch()||d.state.dispatchrun||'']);
 if(!saved.affectedRows)throw new Problem(409,'Lượt sửa runtime đã bị thay thế');
 await logEvent(d.id,'Khôi phục render','Gemini đã sửa riêng cảnh '+sceneId+' · Giữ giọng và các cảnh còn khớp cache');
 return {applied:true};
}

export class CutNeedsAttention extends Error {
 static readonly stage='Bản nháp đã dựng · Cần xem lại';
}

export class PreservedCutNeedsReview extends Error {
 static readonly stage='MP4 đã xuất · Chờ xem lại nội dung';
}
