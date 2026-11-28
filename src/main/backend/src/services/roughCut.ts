import {motionEvidence} from './motionEvidence';
import {preflightScenes} from './preflight';
import {RangeRenderError} from './renderRanges';
import {patchScene} from './sceneCode';
import {editReviewFrames,focusPictures,captureEvidence,assertReceipt,receiptHash,evidenceFileIdentity} from './reviewEvidence';
import {preparedRepair} from './preparedRepair';
import {designPictures,photoRoles} from './designPictures';
import {activity} from './activity';
import {reviewTiming} from './frameSampling';
import {sourceDocuments} from './artifacts';
import {checkSceneContent,contentKey} from './sceneContent';
import {correctSceneText} from './sceneCorrection';
import {validateArtAssets} from './creative';
import {motionDirection} from './agents/motionDirection';
import {outroEvidence} from './outroReview';
import {stepKey,runtimeRecoveryKey} from './pipelineInputs';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {z} from 'zod';
import {db,storage,Problem,rows} from '../config/db';
import {checkpoint,detail,logEvent} from '../models/studio';
import {duration,visualReviewVersion,type Detail,type Plan,type TimelineState} from '../../../../shared/types';
import {fingerprint,mediaIdentity,sourceImages,visualSource,codeIdentity,fileIdentity,mediaFile} from './artifacts';
import {contactSheet,exportVersion,rendererKey} from './render';
import {ffprobe,run} from '../config/media';
import {ask,model} from './agents/cli';
import {agentSkill} from './agents/agentSkills';
import {briefFor,inspectVisual} from './agents';
import {reviseDirection,paintScene} from './agents/StoryboardAgent';
import {QACriticAgent,sourceReviewInput} from './agents/QACriticAgent';
import {conditionCoverage} from './agents/QACriticAgent';
import {conditionGroups,conditionIssues,inclusiveDateIssues,artifactStrings} from './fidelity';
import {compileScene} from './sceneCode';
import {voice} from './voice';
import {video} from './video';
import {validate} from './validate';
import {requestTimelineEdit,applyTimelineEdit} from './chatEdit';

const result=z.object({craftReview:z.object({issues:z.array(z.object({scene:z.number().int().positive(),reason:z.string().min(1)})),observations:z.array(z.string()),uncertainty:z.array(z.string())}),conditionCoverage,issues:z.array(z.object({scene:z.number().int().positive(),kind:z.enum(['render','text','facts','request','timing','quality','aesthetic']),reason:z.string().min(1)})),uncertainty:z.array(z.string()),coverage:z.array(z.string())});
const reviewInstructions='Chỉ xem các ảnh render thực tế, ảnh tư liệu gốc và transcript/timing/probe được cấp. Đối chiếu dữ kiện, qualifiers, required wording trong ảnh và lời đọc với NGUỒN GỐC. Xem cặp frame trước/sau mỗi cut và cửa sổ quanh cue; phân biệt xuất hiện muộn với thiếu hoàn toàn. Chỉ báo blocker khi có bằng chứng chỉ rõ frame/nguồn; aesthetic là tư vấn cho Director. Không tuyên bố đã nghe hoặc xem video đầy đủ. Ghi coverage và uncertainty thực tế: estimates không phải measured word timings; ảnh mẫu không chứng minh toàn chuyển động. Thiếu bằng chứng cho claim trọng yếu thì nêu issue timing/facts/request để dừng an toàn.';
async function assertRun(d:Detail){const [job]=await rows<{run:string}>("SELECT JSON_UNQUOTE(JSON_EXTRACT(state,'$.run')) run FROM jobs WHERE draft_id=?",[d.id]);if(job?.run!==d.state.run)throw new Problem(409,'Stale candidate result belongs to an earlier run');}
function assertEditRevision(d:Detail){if(d.state.request&&d.output?.id!==d.state.request.expectedRevision)throw new Problem(409,'Requested edit revision changed; repair cannot continue');}
function scope(d:Detail){return d.state.request?{kind:'edit',request:d.state.request,head:d.output?.id,skill:d.skill,brand:d.brand,channelProfile:d.channelProfile}:{kind:'generation',plan:d.plan,copy:d.state.copy,brief:briefFor(d),brand:d.brand};}
export async function candidateKey(t:TimelineState,d:Detail){return fingerprint({version:visualReviewVersion,scope:scope(d),priorPictures:d.state.priorpictures,designNote:d.state.designNote,recentVisuals:d.state.designcontext?.recentVisuals,preparedRepair:await preparedRepair(d),reviewer:{skill:await agentSkill('review'),code:await codeIdentity(['src/services/roughCut.ts','src/services/frameSampling.ts','src/services/frameSelection.ts','src/services/motionEvidence.ts','scripts/motion-strips.py','src/services/preparedRepair.ts','src/services/outroReview.ts','src/services/reviewEvidence.ts','src/services/fidelity.ts','src/services/agents/QACriticAgent.ts','src/services/agents/cli.ts','src/services/agents/agentJson.ts']),model,executable:process.env.AGY_PATH||'agy'},renderer:await rendererKey(),timeline:t,media:await mediaIdentity(t),sources:await Promise.all(d.sources.map(async s=>({...s,bytes:s.media?await fileIdentity(await mediaFile(s.media)):null}))),facts:d.plan?.facts,caption:d.state.caption??d.state.request?.caption??d.plan?.caption,request:d.state.request?.instruction});}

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

export async function repairEdit(d:Detail,round:any,review:any){
 if(!d.state.request)throw new Problem(409,'Edited timeline repair requires a revision-scoped request');assertEditRevision(d);await assertRun(d);
 await assertRound(d,round,review);
 if(round.status==='assembled'||round.status==='checked')return true;
 const caption=d.state.caption??d.state.request.caption;
 const instruction='Fix only independently evidenced defects on this actual edited timeline, preserving all other requested changes. Original request: '+d.state.request.instruction;
 const target=(review.issues||[]).filter((i:any)=>i.blocking).map((i:any)=>i.scene-1);const visuals=d.state.timeline.tracks.visual;
 const neighborFiles=target.flatMap((i:number)=>{const previous=visuals[i-1]?.scene,following=visuals[i+1]?.scene;return [(review.shots||[]).filter((s:any)=>s.scene===previous).at(-1)?.file,(review.shots||[]).find((s:any)=>s.scene===following)?.file].filter(Boolean) as string[];});
 const images=[...await sourceImages(d.sources.filter(s=>target.some((i:number)=>visuals[i]?.media===s.media))),...new Set<string>(neighborFiles)];
 if(!round.patch){const patch=await requestTimelineEdit(d,d.state.timeline,caption,instruction,d.state.request.selectedScene,{findings:review,expectedRevision:d.state.request.expectedRevision},images);await assertRound(d,round,review);round.patch=patch;round.status='directed';round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);}
 const fixed=await applyTimelineEdit(d,d.state.timeline,caption,round.patch,instruction);await assertRound(d,round,review);
 round.status='assembled';round.changes={mode:'edit',summary:fixed.summary,scenes:round.patch.edits.map((e:any)=>e.scene),before:fingerprint(d.state.timeline),after:fingerprint(fixed.timeline)};
 round.assemblyKey=await candidateKey(fixed.timeline,{...d,state:{...d.state,timeline:fixed.timeline,caption:fixed.caption}});
 const [result]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs j JOIN drafts d ON d.id=j.draft_id SET j.state=JSON_SET(j.state,'$.timeline',CAST(? AS JSON),'$.caption',?,'$.repairs',CAST(? AS JSON)) WHERE j.draft_id=? AND JSON_UNQUOTE(JSON_EXTRACT(j.state,'$.run'))=? AND JSON_EXTRACT(d.output,'$.id')=?",[JSON.stringify(fixed.timeline),fixed.caption,JSON.stringify(d.state.repairs),d.id,d.state.run,d.state.request.expectedRevision]);
 if(!result.affectedRows)throw new Problem(409,'Edited revision changed before repair commit');return true;
}

async function reportReviewProgress(d:Detail,progress:number,stage:string){
 await db.query("UPDATE jobs SET progress=GREATEST(progress,?),stage=? WHERE draft_id=? AND status='running' AND state->>'$.run'=?",[progress,stage,d.id,d.state.run]);
}

export async function reviewCandidate(d:Detail,options:{publish?:boolean;retained?:boolean}={}){
 const t=validate(d.state.timeline,d),key=await candidateKey(t,d);
 if(!options.retained&&d.state.cutreview?.key===key&&d.state.cutreview.origin==='rendered'){try{await assertReceipt(d.state.cutreview,key);return d.state.cutreview;}catch(e){if(!(e instanceof Problem)||e.status!==409)throw e;}}
 const origin=options.retained?'retained-cut':'rendered';
 const dir=path.join(storage,'roughcuts',d.id,key,origin);await mkdir(dir,{recursive:true});
 if(options.retained&&(fingerprint(d.state.currentcut?.timeline)!==fingerprint(t)||!d.state.currentcut.encodedHash||await evidenceFileIdentity(d.state.currentcut.file)!==d.state.currentcut.encodedHash))throw new Problem(409,'Retained cut changed; cannot refresh its evidence against this timeline');
 if(!options.retained)await activity('Đang chạy thử mã từng cảnh',79,()=>preflightScenes(t));
 const file=options.retained?d.state.currentcut.file:await activity('Đang render bản nháp có giọng đọc',80,()=>exportVersion({id:0,number:0,caption:'',timeline:t,approved:0,created:''},d.state.preservedart?'final':'rough'));
 await assertRun(d);
 const encodedHash=await fileIdentity(file);
 if(options.publish!==false)await checkpoint(d.id,'currentcut',{key,file,encodedHash,url:'/api/drafts/'+d.id+'/rough-cut',timeline:t,frames:duration(t),status:'reviewing'});
 if(options.publish!==false)await reportReviewProgress(d,83,'MP4 đã dựng · Trích khung hình để kiểm tra');
 const probe=JSON.parse((await run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',file],{windowsHide:true})).stdout);
 const streams=probe.streams||[];if(t.format==='video'&&(!streams.some((s:any)=>s.codec_type==='video'&&Number(s.nb_frames)===duration(t))||t.tracks.voice.length&&!streams.some((s:any)=>s.codec_type==='audio')))throw Error('Rough cut media/frame verification failed');
 const request=d.state.request;
 const focusFrames=request?.timeline?editReviewFrames(request.instruction,request.timeline,t).flatMap(f=>[f-1,f,f+1]):[];
 const ending=outroEvidence(t,d.channelProfile);
 if(ending?.visualStart!==undefined)focusFrames.push(ending.visualStart+ending.holdFrame);
 if(ending?.voiceStart!==undefined&&ending.voiceFrames)focusFrames.push(ending.voiceStart+ending.voiceFrames-1);
 const sheet=await activity('Đang trích khung hình từ MP4',84,()=>contactSheet(t,file));
 const focus=await focusPictures(t,file,dir,focusFrames,sheet.shots);
 const movement=await activity('Đang trích chuỗi khung hình kiểm tra chuyển động',85,()=>motionEvidence(t,file,dir,[...sheet.shots,...focus]));
 const samples=[...sheet.shots,...focus.filter(f=>!sheet.shots.some(s=>s.frame===f.frame)),...movement.shots.filter(f=>!sheet.shots.some(s=>s.frame===f.frame)&&!focus.some(s=>s.frame===f.frame))].sort((a,b)=>a.frame-b.frame);
 const render=options.retained?{origin,originalKey:d.state.currentcut.key,encodedHash,timelineHash:fingerprint(t)}:{origin,...JSON.parse(await readFile(file+'.json','utf8'))};const prepared=await preparedRepair(d);const originals=[...await sourceImages(d.sources),...(prepared.images||[])];
 const manifest=options.retained?path.join(dir,'retained.json'):file+'.json';if(options.retained)await writeFile(manifest,JSON.stringify(render));
 // Keep the exact evidence and per-frame files; later artists receive real
 // neighbors from this candidate, never imagined continuation thumbnails.
 const craftFrames=t.tracks.visual.filter(c=>c.scene!=='channel-outro').map(c=>{
  const target=c.start+Math.floor(c.duration*.65);
  return samples.filter(s=>s.scene===c.scene).sort((a,b)=>Math.abs(a.frame-target)-Math.abs(b.frame-target))[0];
 }).filter(Boolean);
 const priorPictures=await designPictures(undefined,d.state.priorpictures);
 const reviewImages=[...sheet.sheets,...originals,...focus.map(s=>s.file),...craftFrames.map(s=>s.file),...movement.strips.map(s=>s.file),...priorPictures];
 const focusPhotos=focus.map((s,i)=>({photoIndex:sheet.sheets.length+originals.length+i,frame:s.frame,scene:s.scene}));
 const sourceEvidence=d.sources.map(s=>({
  id:s.id,kind:s.kind,label:s.label,media:s.media,error:s.error,
  extracted:s.kind==='text'&&s.analysis?.reader==='manual-text-v1'
   ? (s.analysis.facts||[]).map(f=>f.quote).join('\n') : s.extracted
 }));
 const craftInput={craftCheck:true,operatorFeedback:d.state.designNote,
  format:d.format,phoneWidth:360,artDirection:d.plan?.artDirection,visualIdentity:d.plan?.visualIdentity,
  actualFrames:craftFrames.map((s,i)=>({photoIndex:sheet.sheets.length+originals.length+focus.length+i,scene:s.scene,frame:s.frame})),
  motionStrips:movement.strips.map((s,i)=>({photoIndex:sheet.sheets.length+originals.length+focus.length+craftFrames.length+i,scene:s.scene,windows:s.windows.map(w=>w.map(f=>f.frame))})),
  previousDesignPhotoIndices:priorPictures.map((_,i)=>sheet.sheets.length+originals.length+focus.length+craftFrames.length+movement.strips.length+i),
  scenes:t.tracks.visual.filter(c=>c.scene!=='channel-outro').map(c=>({
   scene:c.scene,seconds:c.duration/t.fps,narration:t.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text,
   visualBrief:d.plan?.scenes.find(s=>s.sceneId===c.scene)?.visualBrief
  }))
 };
 const packet={craftInput,motionStrips:movement.strips.map((s,i)=>({scene:s.scene,photoIndex:sheet.sheets.length+originals.length+focus.length+craftFrames.length+i,windows:s.windows.map(w=>w.map(f=>f.frame))})),phoneViewing:{width:360,height:640},designNote:d.state.designNote,priorStylePhotoIndices:priorPictures.map((_,i)=>reviewImages.length-priorPictures.length+i),creativeRequests:d.sources.filter(s=>s.kind==='text').map(s=>s.extracted),
  approvedScenes:request?undefined:d.plan?.scenes.map(s=>({scene:s.sceneId,line:s.line,screenText:s.screenText})),
  visualIdentity:d.plan?.visualIdentity,recentVisuals:d.state.designcontext?.recentVisuals,focusPhotos,editInstruction:request?.instruction,selectedScene:request?.selectedScene,focusFrames,key,encodedHash,render,format:d.format,channelProfile:d.channelProfile,preparedOutroTimeline:ending,preparedRepairEvidence:prepared.data,conditionGroups:conditionGroups(d.sources),frameOrigin:{file,method:'FFmpeg select by zero-based decoded MP4 frame number'},probe,frameCoverage:samples.map(s=>({frame:s.frame,scene:s.scene,label:s.label,file:s.file})),transcript:t.tracks.voice.map(c=>({scene:c.scene,text:c.text,spoken:c.spoken,start:c.start,frames:c.duration,media:c.media})),cues:t.tracks.visual.map(c=>({scene:c.scene,start:c.start,frames:c.duration,...reviewTiming(c),sounds:c.sounds})),sfx:t.tracks.music.filter(c=>c.sfx),sources:sourceEvidence,caption:d.state.caption??d.plan?.caption,limitations:['Frame samples only; no native audio/video model inspection','WAV length verifies duration only; estimate cues do not measure speech locations','Word/token maps are summarized; samples cover scene boundaries, coarse anchors, literal cue references and SFX, not every word or every dynamic visual state']};
 await writeFile(path.join(dir,'packet.json'),JSON.stringify(packet,null,2));await copyFile(sheet.sheet,path.join(dir,'frames.png'));
 const evidence=await captureEvidence(path.join(dir,'packet.json'),reviewImages,samples,manifest);
 if(options.publish!==false)await reportReviewProgress(d,88,'Đang đối chiếu khung hình và lời đọc với tư liệu');
 const reviewed=await activity('Đang chờ AI review khung hình và tư liệu',88,async()=>ask(result,await agentSkill('review')+'\n'+reviewInstructions+' Creative requests describe intent. Never demand a headline or policy benefit unsupported by original factual sources. Independently verify visible facts. An approved screen label can add detail beyond narration when both are accurate. Review actual sampled appearance against visualIdentity and recentVisuals, accounting for explicit visual requests; When the user explicitly asks to fix repeated design and priorStylePhotoIndices are available, failure to materially change that design is a request issue; compare specific visible structure, subject imagery and text scale in both photos. Otherwise aesthetic preference stays advisory. For subtle motion, state what is visibly displaced between identified samples and record uncertainty when the displacement is unreadable. Complete craftReview in this same review, based on the actual encoded frames and motion strips. A material craft blocker needs evidence of unreadable focal content, a collision, incorrect sampled visual order, or an unmet explicit operator request. The visualBrief is creative guidance, not an independent acceptance contract. Do not block solely for lacking a named 3D effect, a particular material technique, subjective embellishment, or for using readable polished cards that meet the request. Put optional improvements in observations. Source-correct words do not excuse unreadable content. Report exact scene/frame evidence for every craft issue. Prepared recommendations, proposed voices and proposed preview are UNAPPLIED. Judge only the current encoded frames and transcript. Audit every conditionGroups item separately: exact source/scope; applies=true requires scopeClaim quoted verbatim from transcript/caption and every numbered condition represented by exact candidate wording or [] if missing. Preserve inclusive dates and if-any qualifiers. A prepared follow clip may settle and hold its logo while the voice continues; that is intentional, not a freeze defect. Do not invent a requirement that channel-topic CTA repeats the subject of every story.',packet,reviewImages,await sourceDocuments(d.sources)));
 const craftReview=reviewed.craftReview,sourceReviewPerformed=true;
 reviewed.issues.push(...craftReview.issues.map(i=>({...i,kind:'quality' as const})));
 await assertRun(d);if(await candidateKey(t,d)!==key)throw new Problem(409,'Candidate dependencies changed during review');
 const artifacts=artifactStrings([packet.caption,t.tracks.voice.map(c=>c.text),t.tracks.visual.map(c=>({text:c.text,tsx:c.tsx}))]);
 const fidelity=sourceReviewPerformed?[...inclusiveDateIssues(d.sources,packet.caption,artifacts),...conditionIssues(packet.conditionGroups,reviewed.conditionCoverage,artifacts)]:[];
 const endingIndex=t.tracks.visual.findIndex(c=>c.scene===ending?.visualScene);
 const endingScene=endingIndex<0?t.tracks.visual.length:endingIndex+1;
 for(const reason of ending?.issues||[])reviewed.issues.push({scene:endingScene,kind:'request',reason});
 reviewed.issues.push(...fidelity.map(i=>({scene:1,kind:'facts' as const,reason:i.reason})));
 const issues=reviewed.issues.map(i=>({...i,blocking:i.kind!=='aesthetic'}));
 if(await fileIdentity(file)!==encodedHash)throw new Problem(409,'Encoded candidate changed during review');
 const receipt={...reviewed,craftReview,sourceReviewPerformed,issues,key,origin,model,encodedHash,pass:!issues.some(i=>i.blocking),version:visualReviewVersion,dir,file,evidence,shots:samples,packet:path.join(dir,'packet.json')};
 Object.assign(receipt,{receiptHash:receiptHash(receipt)});await assertReceipt(receipt,key);
 await writeFile(path.join(dir,'review.json'),JSON.stringify(receipt,null,2));if(options.publish!==false){await checkpoint(d.id,'cutreview',receipt);await checkpoint(d.id,'visualreview',receipt);}return receipt;
}

function spec(scene:Plan['scenes'][number]){const {tsx,...rest}=scene;return rest;}
function artSpec(scene:Plan['scenes'][number]){return {visualBrief:scene.visualBrief,screenText:scene.screenText,source:scene.source,background:scene.background};}
function directedPlan(plan:Plan){return {...plan,scenes:plan.scenes.map(spec)};}
function proposalKey(round:any){return fingerprint({binding:round.binding,plan:round.plan?directedPlan(round.plan):undefined,copy:round.copy,patch:round.patch});}
function legacyRound(round:any){return !round.mode||!round.binding||(round.status==='directed'&&!round.proposalKey);}
export async function recoverLegacyRound(d:Detail,round:any){
 assertEditRevision(d);await assertRun(d);
 // Unknown old bindings are never manufactured. Keep the original decision and
 // its evidence, then independently judge it against newly inspected media.
 if(!round.recovery){round.recovery={phase:'review',originalRound:structuredClone(round),originalCut:structuredClone(d.state.currentcut)};await checkpoint(d.id,'repairs',d.state.repairs);}
 const recovery=round.recovery,key=await candidateKey(d.state.timeline,d);
 let review=recovery.review;
 if(review){try{await assertReceipt(review,key);}catch{recovery.previousReviews??=[];recovery.previousReviews.push(review);review=undefined;}}
 if(!review){const retained=fingerprint(d.state.currentcut?.timeline)===fingerprint(d.state.timeline);review=await reviewCandidate(d,{publish:false,retained});recovery.review=review;await checkpoint(d.id,'repairs',d.state.repairs);}
 const hasProposal=!!(round.plan||round.patch);
 if(hasProposal&&review.issues.some((i:any)=>i.blocking)){
  const data={scope:scope(d),basePlan:d.state.request?undefined:d.plan,timeline:d.state.timeline,review,preparedRepairEvidence:(await preparedRepair(d)).data,proposal:{plan:round.plan,copy:round.copy,patch:round.patch}};
  const input=fingerprint({data,code:await codeIdentity(['src/services/roughCut.ts','src/services/agents/cli.ts']),model});
  let checked=recovery.validation;
  if(checked){const {input:prior,hash,...result}=checked;if(prior!==input||hash!==fingerprint(result))checked=undefined;}
  if(!checked){const result=d.state.request&&round.plan?{compatible:false,reason:'Generation proposal cannot replace an edited timeline'}:await ask(z.object({compatible:z.boolean(),reason:z.string().min(1)}),await agentSkill('review')+'\nIndependently revalidate this preserved legacy proposal against the actual refreshed cut, current base plan, sources, and requested revision. Do not rewrite or apply it. compatible=true only if executing this exact proposal remains appropriate and addresses current material findings without undoing current changes. Otherwise reject it; do not invent old provenance. Images are sampled encoded frames and original sources, not full-video inspection.',data,review.evidence.images);await assertRun(d);await assertReceipt(review,await candidateKey(d.state.timeline,d));checked={...result,input,hash:fingerprint(result)};recovery.validation=checked;await checkpoint(d.id,'repairs',d.state.repairs);}
  if(!checked.compatible){round.status='rejected';recovery.phase='rejected';round.recheck=review;await checkpoint(d.id,'repairs',d.state.repairs);return false;}
 }
 recovery.phase='validated';round.mode=d.state.request?'edit':'generation';round.input=review.key;round.findings=review;round.binding=await repairBinding(d,review);
 delete round.fidelity;delete round.art;
 if(!review.issues.some((i:any)=>i.blocking)){round.status='checked';round.assemblyKey=key;round.recheck=review;recovery.execution='not-needed';}
 else {round.status=hasProposal?'directed':'pending';if(hasProposal)round.proposalKey=proposalKey(round);}
 await checkpoint(d.id,'repairs',d.state.repairs);return true;
}
export async function repairBinding(d:Detail,review:any){const key=await candidateKey(d.state.timeline,d);await assertReceipt(review,key);return fingerprint({candidate:key,review:review.receiptHash,scope:scope(d)});}
async function assertRound(d:Detail,round:any,review:any){
 assertEditRevision(d);await assertRun(d);
 if(round.status==='assembled'||round.status==='checked'){
  if(!round.assemblyKey||round.assemblyKey!==await candidateKey(d.state.timeline,d))throw new Problem(409,'Stale assembled repair dependencies; preserve receipt and recheck the current candidate');return;
 }
 if(round.mode!==(d.state.request?'edit':'generation')||round.input!==review?.key||round.binding!==await repairBinding(d,review))throw new Problem(409,'Stale repair evidence or plan dependencies; review current candidate before continuing this reserved round');
 if(round.status==='directed'&&round.proposalKey!==proposalKey(round))throw new Problem(409,'Stale directed repair proposal; consumed plan binding changed');
}
export async function artistInput(d:Detail,next:Plan,scene:Plan['scenes'][number],index:number,review:any,narration:unknown){
 const priorId=next.scenes[index-1]?.sceneId,followingId=next.scenes[index+1]?.sceneId;
 const neighbors=(review.shots||[]).filter((s:any)=>s.scene===priorId||s.scene===followingId);
 const neighborShots=[neighbors.filter((s:any)=>s.scene===priorId).at(-1),neighbors.find((s:any)=>s.scene===followingId)].filter(Boolean);
 const neighborFiles=neighborShots.map((s:any)=>s.file) as string[];
 const {images:allImages,...shared}=briefFor(d);
 const sourcePhotos=await sourceImages(d.sources.filter(s=>s.id===scene.source).map(s=>visualSource(s,scene.sourcePage)));
 const ownShots=(review.shots||[]).filter((s:any)=>s.scene===scene.sceneId);
 const ownFrame=ownShots[Math.floor(ownShots.length*.65)];
 const ownFiles=ownFrame?[ownFrame.file]:[];
 const roles=photoRoles(sourcePhotos.length,neighborFiles.length,d.state.designcontext?.board,d.state.priorpictures?.length||0,ownFiles.length);
 const brief={...shared,currentSceneFrame:ownFrame?{frame:ownFrame.frame,scene:ownFrame.scene}:undefined,photoRoles:roles,visualIdentity:next.visualIdentity||shared.visualIdentity,artDirection:next.artDirection,evidence:{facts:[]},approvedWording:{line:scene.line,screenText:scene.screenText},images:allImages.filter(s=>s.id===scene.source)};
 const data={brief,scene:{...spec(scene),narration,neighbors:neighborShots},index,otherScenes:[next.scenes[index-1],next.scenes[index+1]].filter(Boolean).map(s=>({sceneId:s.sceneId,brief:s.visualBrief}))};
 const images=[...sourcePhotos,...ownFiles,...neighborFiles,...await designPictures(d.state.designcontext?.board,d.state.priorpictures)];
 const key=fingerprint({data,images:await Promise.all(images.map(async file=>({file,hash:await evidenceFileIdentity(file)}))),skill:await agentSkill('scene'),guide:await motionDirection(),code:await codeIdentity(['src/services/agents/StoryboardAgent.ts','src/services/agents/cli.ts','src/services/agents/agentJson.ts']),model,executable:process.env.AGY_PATH||'agy'});
 return {data,images,key};
}
async function fidelityInput(d:Detail,next:Plan,copy:unknown){
 return sourceReviewInput({...briefFor(d),sources:d.sources},copy,directedPlan(next),await sourceImages(d.sources));
}
function visualStyle(plan:Plan){
 const v=plan.visualIdentity;
 return v?{material:v.material,lighting:v.lighting,layout:v.layout,environment:v.environment,motif:v.motif,palette:v.palette}:plan.artDirection;
}
export async function repairPlan(d:Detail,round:any,review:any){
 if(d.state.request)throw new Problem(409,'Generation plan repair cannot replace a chat-edit timeline');
 await assertRound(d,round,review);
 // Assembly is a durable boundary. Its diff describes the preceding candidate;
 // comparing it to the already committed plan would erase that evidence.
 if(round.status==='assembled'||round.status==='checked')return true;
 let next:Plan=round.plan;
 if(!next){
  const findings={issues:review.issues,coverage:review.coverage,uncertainty:review.uncertainty};
  const targetIndices=[...new Set<number>(review.issues.filter((i:any)=>i.blocking).map((i:any)=>i.scene-1))];
  const targetPhotos=targetIndices.flatMap(i=>{
   const scene=d.state.timeline.tracks.visual[i]?.scene;
   const shots=(review.shots||[]).filter((s:any)=>s.scene===scene);
   const shot=shots[Math.floor(shots.length*.65)];return shot?[shot.file]:[];
  });
  const proposal=await reviseDirection({...briefFor(d),repairPhotoScenes:targetIndices.map(i=>d.state.timeline.tracks.visual[i]?.scene)},{...directedPlan(d.plan!),copy:d.state.copy,preparedRepairEvidence:(await preparedRepair(d)).data},findings,targetPhotos);
  await assertRound(d,round,review);
  const ids=proposal.scenes.map((s,i)=>s.sceneId||'repair-'+round.number+'-'+i);if(new Set(ids).size!==ids.length)throw Error('Director returned duplicate scene IDs');
  next={...d.plan!,...proposal,scenes:proposal.scenes.map((s,i)=>({...s,sceneId:ids[i]})),caption:proposal.copy.captions[d.channel]};
  round.plan=next;round.copy=proposal.copy;round.status='directed';round.proposalKey=proposalKey(round);await checkpoint(d.id,'repairs',d.state.repairs);
 }
 const copy={...(round.copy||d.state.copy),captions:{...(round.copy||d.state.copy)?.captions,[d.channel]:next.caption}};
 const fidelityKey=await fidelityInput(d,next,copy);let qa=round.fidelity;
 if(qa){const {input,hash,...result}=qa;if(input!==fidelityKey||hash!==fingerprint(result))throw new Problem(409,'Stale source-fidelity recheck; consumed plan/evidence changed');qa=result;}
 else {
  if(d.state.review?.pass&&!d.state.review.issues?.length&&d.state.reviewinput?.input===fidelityKey&&d.state.reviewinput.hash===fingerprint(d.state.review)){
   qa=d.state.review;await logEvent(d.id,'Dùng lại','Kiểm tra nguồn · Lời đọc, chữ, caption và bytes tư liệu vẫn khớp');
  }else qa=await activity('Gemini đang kiểm tra nguồn của kịch bản sửa',80,async()=>QACriticAgent({...briefFor(d),sources:d.sources},copy,directedPlan(next),await sourceImages(d.sources)));
  await assertRound(d,round,review);
  if(fidelityKey!==await fidelityInput(await detail(d.id),next,copy))throw new Problem(409,'Đầu vào kiểm tra nguồn đã thay đổi trong lúc xử lý');
  round.fidelity={...qa,input:fidelityKey,hash:fingerprint(qa)};await checkpoint(d.id,'repairs',d.state.repairs);
 }
 await assertRun(d);
 if(!qa.pass||qa.issues.length){round.status='rejected';round.recheck=qa;await checkpoint(d.id,'repairs',d.state.repairs);return false;}
 const changes:any[]=[];
 validateArtAssets(d,next.scenes);
 const beforeOrder=d.plan!.scenes.map(s=>s.sceneId),afterOrder=next.scenes.map(s=>s.sceneId);
 if(fingerprint(beforeOrder)!==fingerprint(afterOrder))changes.push({operation:'structure',story:true,before:beforeOrder,after:afterOrder,added:afterOrder.filter(id=>!beforeOrder.includes(id)),removed:beforeOrder.filter(id=>!afterOrder.includes(id))});
 let persistence=Promise.resolve();
 const persist=()=>{
  const pending=persistence.then(()=>checkpoint(d.id,'repairs',d.state.repairs));
  persistence=pending.catch(()=>{});return pending;
 };
 const processScene=async(i:number)=>{
  const scene=next.scenes[i];
  const old=d.plan!.scenes.find(s=>s.sceneId===scene.sceneId);
  const repaint=!old||fingerprint(visualStyle(d.plan!))!==fingerprint(visualStyle(next))||fingerprint(artSpec(old))!==fingerprint(artSpec(scene));
  const narration=scene.line.trim()?await voice(scene.line,d.brand):null;
  const followingId=next.scenes[i+1]?.sceneId;
  const packet=await artistInput(d,next,scene,i,review,narration),input=packet.key;
  const cache=round.art?.[scene.sceneId!];
  if(repaint){
   if(cache){if(cache.input!==input||cache.hash!==fingerprint(cache.tsx))throw new Problem(409,'Stale scene-art input or bytes; source/neighbor/brief dependencies changed');scene.tsx=cache.tsx;}
   else {const painted=await paintScene(packet.data.brief,packet.data.scene,i,packet.data.otherScenes,packet.images);await assertRound(d,round,review);if((await artistInput(d,next,scene,i,review,narration)).key!==input)throw new Problem(409,'Stale artist packet changed while painting');scene.tsx=painted.tsx;await compileScene(scene.tsx);round.art??={};round.art[scene.sceneId!]={input,tsx:scene.tsx,hash:fingerprint(scene.tsx)};await persist();}
  }else scene.tsx=old.tsx;
  if(!old||old.tsx!==scene.tsx||old.line!==scene.line||fingerprint(old.screenText||[])!==fingerprint(scene.screenText||[])){
   let audit=cache?.audit?.key===contentKey(scene,next.facts)?cache.audit:await checkSceneContent(scene,next.facts);
   if(!audit.pass){
    scene.tsx=await correctSceneText(scene,audit.issues);
    await compileScene(scene.tsx);
    audit=await checkSceneContent(scene,next.facts);
    if(!audit.pass)throw Error('Dừng trước render bản sửa: '+audit.issues.join(' · '));
    if(repaint){
     round.art[scene.sceneId!]={input,tsx:scene.tsx,hash:fingerprint(scene.tsx)};
     await assertRound(d,round,review);
     await persist();
    }
   }
  }
  if(repaint&&round.art?.[scene.sceneId!]){
   round.art[scene.sceneId!].audit={key:contentKey(scene,next.facts),pass:true,issues:[]};
   await persist();
  }
  if(!old||fingerprint(spec(old))!==fingerprint(spec(scene))||old.tsx!==scene.tsx)changes.push({scene:scene.sceneId,story:old?.line!==scene.line,art:repaint,timing:old?.line!==scene.line||old?.durationSeconds!==scene.durationSeconds,recheckContinuation:followingId});
 };
 const limit=Number(process.env.AGY_SCENE_CONCURRENCY||3);
 if(!Number.isInteger(limit)||limit<1||limit>6)throw Error('AGY_SCENE_CONCURRENCY cần nằm trong khoảng 1–6');
 let cursor=0,failure:unknown;
 const worker=async()=>{while(cursor<next.scenes.length&&!failure){
  const i=cursor++;
  try{await processScene(i);}catch(error){failure=error;throw error;}
 }};
 const settled=await Promise.allSettled(Array.from({length:Math.min(limit,next.scenes.length)},worker));
 await persistence;
 const rejected=settled.find(r=>r.status==='rejected');
 if(rejected?.status==='rejected')throw rejected.reason;
 changes.sort((a,b)=>next.scenes.findIndex(s=>s.sceneId===a.scene)-next.scenes.findIndex(s=>s.sceneId===b.scene));
 round.changes=changes;round.plan=next;
 const timeline=validate(await video(d.brand,d.channel,d.template,next,d.sources,async()=>{},d.channelProfile),d);
 await assertRound(d,round,review);round.status='assembled';
 // Commit plan, timeline, history and caption in one DB write so retries cannot
 // observe a new story paired with the preceding candidate's media.
 const nextState={...d.state,timeline,caption:next.caption,repairs:d.state.repairs,copy:round.copy??d.state.copy??null,story:{artDirection:next.artDirection,musicMood:next.musicMood,scenes:next.scenes.map(spec)},review:qa,reviewinput:{input:fidelityKey,hash:fingerprint(qa)}};
 const nextDetail={...d,plan:next,state:nextState};const keys={...d.state.stepkeys};for(const stage of ['qa','art','media'])keys[stage]=await stepKey(nextDetail,stage);
 round.assemblyKey=await candidateKey(timeline,nextDetail);
 await assertRun(d);
 const [committed]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs SET plan=?,state=JSON_SET(state,'$.timeline',CAST(? AS JSON),'$.caption',?,'$.repairs',CAST(? AS JSON),'$.copy',CAST(? AS JSON),'$.story',CAST(? AS JSON),'$.review',CAST(? AS JSON),'$.reviewinput',CAST(? AS JSON),'$.stepkeys',CAST(? AS JSON)) WHERE draft_id=? AND JSON_UNQUOTE(JSON_EXTRACT(state,'$.run'))=?",[JSON.stringify(next),JSON.stringify(timeline),next.caption,JSON.stringify(d.state.repairs),JSON.stringify(nextState.copy??null),JSON.stringify(nextState.story),JSON.stringify(qa),JSON.stringify(nextState.reviewinput),JSON.stringify(keys),d.id,d.state.run]);
 if(!committed.affectedRows)throw new Problem(409,'Stale repair commit belongs to an earlier run');
 await logEvent(d.id,'Product Director','Vòng '+round.number+': '+changes.map(c=>c.scene+': '+[c.story?'story':'',c.art?'art':'',c.timing?'timing':''].filter(Boolean).join('/')).join(' · '));
 return true;
}

export async function repairRenderFailure(d:Detail,error:RangeRenderError){
 await assertRun(d);
 if(error.scenes.length!==1)throw error;
 const sceneId=error.scenes[0],clip=d.state.timeline.tracks.visual.find((c:any)=>c.scene===sceneId);
 if(!clip?.tsx||!clip.code)throw error;
 const sourceHash=fingerprint(clip.tsx),binding=await runtimeRecoveryKey(d);
 const attempts=d.state.renderrepairs||[];
 let attempt=attempts.find((a:any)=>a.scene===sceneId&&a.before===sourceHash&&a.binding===binding&&['pending','proposed'].includes(a.status));
 if(!attempt){
  if(attempts.filter((a:any)=>a.scene===sceneId).length>=2){await checkpoint(d.id,'stopreason','runtime-repair-exhaustion');throw Error('Cảnh vẫn chưa chạy được sau hai lượt sửa. Cần đổi yêu cầu hoặc kiểm tra mã cảnh trước khi dựng tiếp.');}
  attempt={scene:sceneId,before:sourceHash,binding,error:error.message,status:'pending',at:new Date().toISOString()};
  attempts.push(attempt);
  await checkpoint(d.id,'renderrepairs',attempts);
 }
 await checkpoint(d.id,'renderfailure',{timeline:fingerprint(d.state.timeline),binding,scene:sceneId,message:error.message});
 if(!attempt.patch){
  let contractError='';
  try{await compileScene(clip.tsx);}catch(error){contractError=(error as Error).message;}
  const patch=await activity('Gemini đang sửa lỗi chạy cảnh '+sceneId,79,()=>ask(
   z.object({replacements:z.array(z.object({search:z.string().min(1),replace:z.string()})).min(1).max(12)}),
   'Read the supplied scene TSX, then return the JSON patch directly. Fix the actual runtime error using small unique exact search/replace edits. Keep all visible wording, imagery, layout, animation intent and timing. Verify numeric values used by interpolate: cueFrame returns a number, resolveCue returns a cue object or undefined. Use the runtime props contract. Correct code only. Return a minimal patch, not a rewritten scene.',
   {previousAttempts:attempts.filter((a:any)=>a.scene===sceneId&&a.status==='rejected').map((a:any)=>({reason:a.reason,patch:a.patch})),tsx:clip.tsx,contractError,error:error.message,scene:sceneId,range:[error.from,error.to],runtimeProps:{durationInFrames:clip.duration,sceneDurationInFrames:clip.duration,speechDurationInFrames:clip.speechFrames,cueCount:clip.cues?.length,cueSamples:clip.cues?.slice(0,3),narration:clip.text}}));
  await assertRun(d);
  attempt.patch=patch.replacements;attempt.status='proposed';
  await checkpoint(d.id,'renderrepairs',attempts);
 }
 let tsx:string,code:string;
 try{tsx=patchScene(clip.tsx,attempt.patch);code=await compileScene(tsx);}
 catch(error){attempt.status='rejected';attempt.reason=(error as Error).message;await checkpoint(d.id,'renderrepairs',attempts);return;}
 const planned=d.plan?.scenes.find(s=>s.sceneId===sceneId);
 if(!planned)throw Error('Không có cảnh đã duyệt tương ứng để kiểm tra bản sửa runtime');
 const audit=await checkSceneContent({...planned,tsx},d.plan!.facts);
 if(!audit.pass){attempt.status='rejected';attempt.reason=audit.issues.join(' · ');await checkpoint(d.id,'renderrepairs',attempts);return;}
 const current=await detail(d.id);await assertRun(d);
 if(await runtimeRecoveryKey(current)!==binding)throw new Problem(409,'Đầu vào đổi trong lúc sửa runtime');
 const target=current.state.timeline.tracks.visual.find((c:any)=>c.scene===sceneId);
 Object.assign(target,{tsx,code});current.plan!.scenes.find(s=>s.sceneId===sceneId)!.tsx=tsx;
 current.state.renderfailure={timeline:fingerprint(current.state.timeline),binding:await runtimeRecoveryKey(current),scene:sceneId,message:error.message};
 Object.assign(attempt,{status:'applied',after:fingerprint(tsx)});
 const keys={...current.state.stepkeys};for(const stage of ['art','media'])keys[stage]=await stepKey(current,stage);
 const [saved]=await db.query<import('mysql2').ResultSetHeader>(
  "UPDATE jobs SET plan=?,state=JSON_SET(state,'$.timeline',CAST(? AS JSON),'$.renderfailure',CAST(? AS JSON),'$.renderrepairs',CAST(? AS JSON),'$.stepkeys',CAST(? AS JSON)) WHERE draft_id=? AND state->>'$.run'=?",
  [JSON.stringify(current.plan),JSON.stringify(current.state.timeline),JSON.stringify(current.state.renderfailure),JSON.stringify(attempts),JSON.stringify(keys),d.id,d.state.run]);
 if(!saved.affectedRows)throw new Problem(409,'Lượt sửa runtime đã bị thay thế');
 await logEvent(d.id,'Khôi phục render','Gemini đã sửa riêng cảnh '+sceneId+' · Giữ giọng và các cảnh còn khớp cache');
}

export class CutNeedsAttention extends Error {
 static readonly stage='Bản nháp đã dựng · Cần xem lại';
}

export class PreservedCutNeedsReview extends Error {
 static readonly stage='MP4 đã xuất · Chờ xem lại nội dung';
}

export async function voicedReview(id:string){
 let d=await detail(id);
 assertEditRevision(d);
 const expectedRun=d.state.run;
 if(d.format!=='video'){const review=await inspectVisual(d.state.timeline,{sources:d.sources,caption:d.state.caption??d.plan?.caption});await checkpoint(id,'visualreview',review);if(!review.pass)throw Error('Post frame review failed');await checkpoint(id,'visual',true);return;}
 const history=d.state.repairs||{version:1,rounds:[]};await checkpoint(id,'repairs',history);
 for(;;){
  d=await detail(id);if(d.state.run!==expectedRun)throw new Problem(409,'Stale rough-cut loop belongs to an earlier run');const pending=d.state.repairs.rounds.find((r:any)=>r.kind==='rough'&&['pending','directed'].includes(r.status));
  if(pending){
   let refresh=legacyRound(pending);
   if(!refresh)try{await assertRound(d,pending,pending.findings);}catch(e){if(!(e instanceof Problem)||e.status!==409)throw e;refresh=true;await logEvent(id,'Khôi phục','Đầu vào review đã đổi; giữ bản dựng, làm mới bằng chứng rồi xét lại đề xuất đang dở.');}
   if(refresh){await recoverLegacyRound(d,pending);continue;}
  }
  if(pending){const applied=d.state.request?await repairEdit(d,pending,pending.findings):await repairPlan(d,pending,pending.findings);d=await detail(id);if(!applied)continue;}
  const assembled=d.state.repairs.rounds.find((r:any)=>r.kind==='rough'&&r.status==='assembled');
  if(assembled&&assembled.assemblyKey!==await candidateKey(d.state.timeline,d)){
   assembled.previousAssemblyKey=assembled.assemblyKey;assembled.status='checked';assembled.recheckReason='Dependencies changed after assembly; new encoded candidate review required';await checkpoint(id,'repairs',d.state.repairs);
  }
  let review;
  try{review=await reviewCandidate(d);}
  catch(error){
   if(!(error instanceof RangeRenderError))throw error;
   await repairRenderFailure(d,error);
   continue;
  }
  d=await detail(id);const rounds=d.state.repairs.rounds;const last=rounds.at(-1);
  if(last?.kind==='rough'&&last.status==='assembled'){if(last.assemblyKey!==review.key)throw new Problem(409,'Stale recheck cannot replace assembled repair receipt');last.status='checked';last.recheck=review;await checkpoint(id,'repairs',d.state.repairs);}
  if(review.pass){await checkpoint(id,'visual',true);await checkpoint(id,'stopreason','ready');return;}
  if(d.state.preservedart){
   const outstanding=review.issues.filter((issue:any)=>issue.blocking);
   await checkpoint(id,'currentcut',{...d.state.currentcut,status:'needs-attention',outstanding});
   await checkpoint(id,'stopreason','preserve-scenes');
   throw new PreservedCutNeedsReview('Đã giữ nguyên các cảnh theo yêu cầu. MP4 sẵn sàng xem trong bản nháp. QA cần xem xét: '+outstanding.map((issue:any)=>issue.reason).join(' · '));
  }
  if(rounds.filter((r:any)=>r.kind==='rough').length>=2){
   await checkpoint(id,'stopreason','review-needed');
   await checkpoint(id,'currentcut',{...d.state.currentcut,status:'needs-attention',outstanding:review.issues.filter((i:any)=>i.blocking)});
   throw new CutNeedsAttention('Bản nháp đã dựng nhưng còn nhận xét cần xem lại. Hãy xem bản cắt và gửi yêu cầu chỉnh sửa; hệ thống đã dừng để tránh lặp lại cùng lượt.');
  }
  rounds.push({number:rounds.length+1,kind:'rough',status:'pending',mode:d.state.request?'edit':'generation',input:review.key,binding:await repairBinding(d,review),findings:review});await checkpoint(id,'repairs',d.state.repairs);
 }
}
