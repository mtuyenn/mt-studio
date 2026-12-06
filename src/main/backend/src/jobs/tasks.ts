import {videoSubject} from '../services/agents/agentSkills';
import {db,rows,Problem,transaction} from '../config/db';
import {archiveRevision} from '../services/revisions';
import {checkMediaPython,checkFFmpeg} from '../config/media';
import {detail,checkpoint,logEvent} from '../models/studio';
import {withJob,writeJob} from '../services/activity';
import {runLayerEdit} from '../services/layerEditQueue';
import {fingerprint} from '../services/artifacts';
import {projectReferences,readReference} from '../services/creative';
import {stepKey,hasRuntimeRecovery,stageInstructionKey,requireDependencies} from '../services/pipelineInputs';
import {creativeTask,sourceReviewTask,inspectVisual} from '../services/agents';
import {readSourceTask,commitSourcesTask,sceneTask,commitArtTask} from '../services/sceneTasks';
import {proposeEditTask,proposeImageTask,collectImagesTask,editedSceneTask,commitEditTask,editedSourceReviewTask} from '../services/editTasks';
import {reviewCandidate,repairPlan,repairEdit,repairBinding,repairContentKey,requirePassingCut,reviewedRender,recoverRepair,repairRenderFailure,repairSceneIds,candidateKey} from '../services/roughCut';
import {RangeRenderError} from '../services/renderRanges';
import {rendererReady,exportVersion} from '../services/render';
import {video} from '../services/video';
import {post} from '../services/post';
import {validate} from '../services/validate';
import {assetsIn,removeUnused} from '../services/retention';
import {visualReviewVersion,type Detail,type Version} from '../../../../shared/types';

export const taskNames=[
 'snapshot','layer.edit','renderer.ready','source.read','evidence.commit','reference.list','reference.read',
 'creative.develop','creative.review','creative.repair-background','creative.repair-story','creative.commit',
 'source.review','source.repair','source.commit',
 'scene.generate','scene.repair-code','scene.audit','scene.repair-text','art.commit','media.assemble',
 'edit.propose','edit.image-propose','edit.collect-images','edit.scene-audit','edit.scene-text','edit.assemble','edit.source-review',
 'visual.review','runtime.propose','runtime.audit','runtime.apply','repair.reserve','repair.recovery-review','repair.recovery-validate','repair.recovery-commit','repair.recovery-reject',
 'repair.direction','repair.caption','repair.fidelity','repair.source-repair','repair.delivery-review','repair.delivery-repair',
 'repair.scene-art','repair.scene-audit','repair.scene-text','repair.assemble',
 'repair.edit-proposal','repair.image-propose','repair.collect-images','repair.edit-caption','repair.edit-scene-audit','repair.edit-scene-text','repair.edit-assemble',
 'post.prepare','export','job.stop',
] as const;
export type TaskName=typeof taskNames[number];
export interface TaskAssignment {requestId:string;label?:string;args?:{sceneId?:string;sourceId?:number;referenceName?:string;round?:number;reason?:string;message?:string;reviewKey?:string};cursor?:unknown}
const completedBy:Partial<Record<TaskName,string>>={'evidence.commit':'evidence','creative.commit':'creative','source.commit':'qa','art.commit':'art','media.assemble':'media','edit.assemble':'edit'};
function taskStage(task:TaskName){
 if(task==='source.read'||task==='evidence.commit'||task==='renderer.ready')return 'evidence';
 if(task.startsWith('creative.'))return 'creative';
 if(task.startsWith('source.'))return 'qa';
 if(task.startsWith('scene.')||task==='art.commit')return 'art';
 if(task==='media.assemble')return 'media';
 if(task.startsWith('edit.'))return 'edit';
 if(task==='visual.review'||task.startsWith('repair.')||task.startsWith('runtime.'))return 'visual';
 return '';
}

function currentRound(d:Detail,number:number|undefined){
 const round=d.state.repairs?.rounds.find((r:any)=>r.number===number);
 if(!round||round.kind!=='rough')throw new Problem(409,'Unknown assigned repair round');
 return round;
}
function proposalScenes(proposal:any){return (proposal?.edits||[]).filter((e:any)=>e.operation!=='remove'&&(e.tsx!==undefined||e.replacements||e.underlay)).map((e:any)=>e.scene);}
export async function taskSnapshot(d:Detail){
 if(['queued','running'].includes(d.state.layeredit?.status))return {status:d.status,layerEdit:true,revisionValid:d.output?.id===d.state.layeredit.request.expectedRevision,completed:{},concurrency:1,rounds:[],sources:[],scenes:[],imageScenes:[]};
 if(d.status==='done')return {status:'done',completed:{visual:true},concurrency:1,rounds:[],sources:[],scenes:[],imageScenes:[]};
 const completed:Record<string,boolean>={};
 for(const stage of ['evidence','creative','qa','art','media','edit','visual']){
  completed[stage]=!!d.state[stage]&&d.state.stepkeys?.[stage]===await stepKey(d,stage);
 }
 if(completed.visual&&d.format==='video')try{await requirePassingCut(d);}catch{completed.visual=false;}
 const concurrency=Number(process.env.AGY_SCENE_CONCURRENCY||5);
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>6)throw Error('AGY_SCENE_CONCURRENCY must be 1–6');
 return {status:d.status,format:d.format,completed,concurrency,request:!!d.state.request,
  revisionValid:!d.state.request||d.output?.id===d.state.request.expectedRevision,
  preservedArt:!!d.state.preservedart,retainedCut:!!(d.state.timeline&&d.state.currentcut?.file&&d.state.currentcut.timeline&&fingerprint(d.state.currentcut.timeline)===fingerprint(d.state.timeline)),runtimeRecovery:await hasRuntimeRecovery(d),
  runtimeRepairs:d.state.renderrepairs?.length||0,runtimeAttempts:(d.state.renderrepairs||[]).reduce((counts:Record<string,number>,a:any)=>({...counts,[a.scene]:(counts[a.scene]||0)+1}),{}),runtimePending:await hasRuntimeRecovery(d)?d.state.renderrepairs?.find((a:any)=>['pending','proposed'].includes(a.status)):undefined,postRepairs:d.state.postrepair?.number||0,
  sources:d.sources.map(s=>s.id),scenes:d.plan?.scenes.map(s=>s.sceneId)||[],
  creativeRepairs:d.state.creativework?.repairCount||0,sourceRepairs:d.state.repairs?.rounds.filter((r:any)=>r.kind==='source').length||0,
  referencesPrepared:!!d.state.designcontext,
  assembledRepair:!!d.state.repairs?.rounds.some((r:any)=>r.kind==='rough'&&r.status==='assembled'),
  imageScenes:d.state.request?.imageScenes||[],editScenes:proposalScenes(d.state.editwork?.proposal),editAssembled:!!d.state.editwork?.result,
  rounds:(d.state.repairs?.rounds||[]).filter((r:any)=>r.kind==='rough').map((r:any)=>({number:r.number,status:r.status,mode:r.mode,
   legacy:!r.mode||!r.binding||(r.status==='directed'&&!r.proposalKey),sourceCorrections:r.sourceCorrections||0,deliveryCorrections:r.deliveryCorrections||0,
   sceneIds:repairSceneIds(d,r),editScenes:proposalScenes(r.patch),
   imageScenes:d.state.request?.imageScenes?[...new Set<string>(r.findings.issues.filter((i:any)=>i.blocking&&i.scope!=='caption').map((i:any)=>d.state.timeline.tracks.visual[i.scene-1]?.scene))]:[],
   caption:!!r.findings?.issues.some((i:any)=>i.blocking&&i.scope==='caption'),hasProposal:!!(r.plan||r.patch)})),
 };
}
async function perform(d:Detail,task:TaskName,args:NonNullable<TaskAssignment['args']>):Promise<any>{
 const id=d.id;
 if(task==='snapshot')return taskSnapshot(d);
 if(task==='layer.edit')return runLayerEdit(d);
 if(task==='renderer.ready'){
  await Promise.all([checkMediaPython(),checkFFmpeg()]);
  await checkpoint(id,'rendererready',await rendererReady());return {ready:true};
 }
 if(task==='source.read')return readSourceTask(id,args.sourceId!);
 if(task==='evidence.commit')return commitSourcesTask(id);
 if(task==='reference.list')return {names:await projectReferences(d)};
 if(task==='reference.read'){if(!(await projectReferences(d)).includes(args.referenceName!))throw new Problem(409,'Video mẫu không thuộc hồ sơ của dự án');await readReference(args.referenceName!);return {read:true};}
 if(task.startsWith('creative.')){
  const result=await creativeTask(id,task.slice(9) as Parameters<typeof creativeTask>[1]);
  return task==='creative.commit'?{committed:true}:result;
 }
 if(task.startsWith('source.')){
  const result=await sourceReviewTask(id,task.slice(7) as Parameters<typeof sourceReviewTask>[1]);
  return task==='source.commit'?{...result,scenes:(await detail(id)).plan!.scenes.map(s=>s.sceneId)}:result;
 }
 if(task.startsWith('scene.'))return sceneTask(id,args.sceneId!,task.slice(6) as Parameters<typeof sceneTask>[2]);
 if(task==='art.commit')return commitArtTask(id);
 if(task==='media.assemble'){
  if(!d.plan||!d.state.art)throw new Problem(409,'Art tasks have not committed');
  const sources=d.sources.filter(s=>!s.error&&s.media&&s.kind!=='text');
  const timeline=d.format==='video'?await video(d.brand,d.channel,d.template,d.plan,sources,async()=>{},d.channelProfile):await post(d.brand,d.channel,d.template,d.plan,sources);
  await checkpoint(id,'timeline',validate(timeline,d));await checkpoint(id,'media',true);return {assembled:true};
 }
 if(task==='post.prepare'){
  const review=d.state.visualreview;
  if(d.format!=='post'||!review||review.pass)throw Error('A failing post review is required');
  const request={instruction:'Fix only the actual frame findings: '+JSON.stringify(review.issues.filter((i:any)=>i.blocking)),timeline:d.state.timeline,caption:d.state.caption??d.plan?.caption??''};
  await checkpoint(id,'postrepair',{number:args.round,request});return {prepared:true};
 }
 if(task==='edit.propose'){
  const result=await proposeEditTask(id);return {...result,scenes:proposalScenes((await detail(id)).state.editwork?.proposal)};
 }
 if(task==='edit.image-propose')return proposeImageTask(id,args.sceneId!);
 if(task==='edit.collect-images'){await collectImagesTask(id);return {scenes:proposalScenes((await detail(id)).state.editwork?.proposal)};}
 if(task==='edit.scene-audit'||task==='edit.scene-text')return editedSceneTask(id,args.sceneId!,task==='edit.scene-audit'?'audit':'repair-text');
 if(task==='edit.assemble')return commitEditTask(id);
 if(task==='edit.source-review')return editedSourceReviewTask(id);
 if(task==='visual.review'){
  const assembled=d.state.repairs?.rounds.at(-1);
  if(d.format==='video'&&assembled?.status==='assembled'&&assembled.assemblyKey!==await candidateKey(d.state.timeline,d)){
   assembled.previousAssemblyKey=assembled.assemblyKey;assembled.status='checked';assembled.recheckReason='Candidate context changed after assembly; independent review required';await checkpoint(id,'repairs',d.state.repairs);
  }
  const review=d.format==='video'?await reviewCandidate(d):await inspectVisual(d.state.timeline,{videoSubject:videoSubject(d),sources:d.sources,caption:d.state.caption??d.plan?.caption});
  const current=await detail(id),last=current.state.repairs?.rounds.at(-1);
  if(last?.kind==='rough'&&last.status==='assembled'){
   if(last.assemblyKey!==(review as any).key)throw new Problem(409,'Repair assembly changed before review');
   last.status='checked';last.recheck=review;await checkpoint(id,'repairs',current.state.repairs);
  }
  if(d.format!=='video')await checkpoint(id,'visualreview',review);
  if(review.pass){await checkpoint(id,'visual',true);await checkpoint(id,'stepkeys',{...current.state.stepkeys,visual:await stepKey(await detail(id),'visual')});}
  return {pass:review.pass,key:(review as any).key,issues:review.issues.map((i:any)=>({...i,sceneId:d.state.timeline.tracks.visual[i.scene-1]?.scene})),rounds:current.state.repairs?.rounds.filter((r:any)=>r.kind==='rough'&&r.status!=='rejected').length||0};
 }
 if(task.startsWith('runtime.')){
  let error=d.state.runtimeFailure;
  if(!error){const pending=d.state.renderrepairs?.find((a:any)=>['pending','proposed'].includes(a.status)),clip=d.state.timeline?.tracks.visual.find((c:any)=>c.scene===pending?.scene);if(pending&&clip)error={scenes:[pending.scene],from:clip.start,to:clip.start+clip.duration-1,message:pending.error};}
  if(!error)throw Error('Missing renderer failure evidence');
  return repairRenderFailure(d,new RangeRenderError(error.scenes,error.from,error.to,Error(error.message)),task.slice(8) as 'propose'|'audit'|'apply');
 }
 if(task==='repair.reserve'){
  const review=d.state.cutreview;
  if(!review||review.pass||review.key!==args.reviewKey)throw new Problem(409,'Current failing encoded review is required');
  if(d.state.preservedart)throw new Problem(409,'Requested scene preservation forbids automatic repainting');
  const history=d.state.repairs||{version:1,rounds:[]};
  let round=history.rounds.find((r:any)=>r.kind==='rough'&&r.input===review.key&&['pending','directed'].includes(r.status));
  if(!round){round={number:history.rounds.length+1,kind:'rough',status:'pending',mode:d.state.request?'edit':'generation',input:review.key,binding:await repairBinding(d,review),contentKey:await repairContentKey(d),findings:review};history.rounds.push(round);await checkpoint(id,'repairs',history);}
  return {round:round.number,caption:review.issues.some((i:any)=>i.blocking&&i.scope==='caption'),imageScenes:d.state.request?.imageScenes?[...new Set<string>(review.issues.filter((i:any)=>i.blocking&&i.scope!=='caption').map((i:any)=>d.state.timeline.tracks.visual[i.scene-1]?.scene))]:[]};
 }
 if(task.startsWith('repair.')){
  const round=currentRound(d,args.round),review=round.findings;
  if(task.startsWith('repair.recovery-'))return recoverRepair(d,round,task.slice('repair.recovery-'.length) as Parameters<typeof recoverRepair>[2]);
  if(task==='repair.image-propose')return proposeImageTask(id,args.sceneId!,round);
  if(task==='repair.collect-images'){await collectImagesTask(id,round);return {collected:true};}
  if(task==='repair.edit-scene-audit'||task==='repair.edit-scene-text')return editedSceneTask(id,args.sceneId!,task==='repair.edit-scene-audit'?'audit':'repair-text',round);
  if(task==='repair.edit-proposal'||task==='repair.edit-caption'||task==='repair.edit-assemble'){
   const operation=task==='repair.edit-proposal'?'proposal':task==='repair.edit-caption'?'caption':'assemble';
   const result=await repairEdit(d,round,review,operation);
   return {...(typeof result==='object'?result:{}),scenes:proposalScenes(round.patch)};
  }
  const result=await repairPlan(d,round,review,task.slice(7) as Parameters<typeof repairPlan>[3],args.sceneId);
  return {...(typeof result==='object'?result:{}),scenes:repairSceneIds(d,round),sourceCorrections:round.sourceCorrections||0,deliveryCorrections:round.deliveryCorrections||0};
 }
 if(task==='export'){
  if(d.format==='post'&&(!d.state.visualreview?.pass||!d.state.visual||d.state.stepkeys?.visual!==await stepKey(d,'visual')))throw new Problem(409,'Current post frame review is required');
  const review=d.format==='video'?await requirePassingCut(d):undefined;
  const timeline=validate(d.state.timeline,d),caption=d.state.caption??d.plan?.caption??'';
  const provisional:Version={id:0,number:0,caption,timeline,approved:0,created:new Date().toISOString()};
  const file=await exportVersion(provisional,'final',reviewedRender(review),{id});
  if(d.format==='video')await requirePassingCut(await detail(id));
  await transaction(async cx=>{
   const [head]=await rows<{output:Version|null}>('SELECT output FROM drafts WHERE id=? FOR UPDATE',[id],cx);
   const [job]=await rows<{run:string;dispatch:string}>("SELECT state->>'$.run' run,state->>'$.dispatchrun' dispatch FROM jobs WHERE draft_id=? FOR UPDATE",[id],cx);
   if(job.run!==d.state.run||job.dispatch!==d.state.dispatchrun||(head.output?.id??null)!==(d.output?.id??null))throw new Problem(409,'Stale final export');
   const output={...provisional,id:Math.max(Date.now(),(head.output?.id||0)+1),number:(head.output?.number||0)+1};
   await archiveRevision(cx,id);
   await cx.query('UPDATE drafts SET output=?,export_path=? WHERE id=?',[JSON.stringify(output),file,id]);
   await cx.query("UPDATE jobs SET status='done',progress=100,stage='Sẵn sàng xem và chỉnh sửa',error=NULL,state=JSON_SET(state,'$.render',true,'$.stopreason','ready') WHERE draft_id=?",[id]);
  });
  await removeUnused([...assetsIn(d.output?.timeline),...(d.export_path?[d.export_path]:[])]).catch(()=>{});
  return {done:true};
 }
 if(task==='job.stop'){
  const round=args.round?currentRound(d,args.round):undefined;
  if(args.reason==='review-needed'&&round&&(Number(round.sourceCorrections||0)>=2||Number(round.deliveryCorrections||0)>=2)){
   round.status='rejected';round.recheck=round.fidelity||round.delivery;await checkpoint(id,'repairs',d.state.repairs);
  }
  await writeJob(id,"status='failed',stage='Bản nháp cần xem lại',error=?,state=JSON_SET(state,'$.stopreason',?)",[args.message||'n8n đã dừng tại giới hạn vòng sửa.',args.reason||'review-needed']);return {stopped:true};
 }
 throw new Problem(404,'Unknown task');
}

const activeTasks=new Set<string>();
export async function runDispatchedTask(id:string,task:TaskName,dispatch:string,assignment:TaskAssignment){
 const before=await detail(id);
 if(task!=='snapshot'&&(before.published||before.output?.finalized))throw new Problem(409,'Published video or legacy MP4-only project is immutable');
 if(before.state.dispatchrun!==dispatch||!['running','done'].includes(before.status))throw new Problem(409,'Workflow execution no longer owns this job');
 if(task!=='snapshot'&&task!=='job.stop'&&task!=='layer.edit'&&before.state.request&&before.output?.id!==before.state.request.expectedRevision)return {draftId:id,runId:dispatch,task,cursor:assignment.cursor,args:assignment.args,requestId:assignment.requestId,result:{ok:false,kind:'revision',message:'Requested edit revision changed; open the current draft before editing.'}};
 const requestKey='task'+fingerprint(assignment.requestId).slice(0,32),identity=fingerprint({task,args:assignment.args||{},dispatch});
 return withJob(id,before.state.run,async()=>{
  const lock=fingerprint({id:task==='reference.read'?undefined:id,task,args:assignment.args});
  if(activeTasks.has(lock))return {draftId:id,runId:dispatch,task,cursor:assignment.cursor,args:assignment.args,requestId:assignment.requestId,result:{ok:false,kind:'busy',message:'Task is still running'}};
  activeTasks.add(lock);
  try{
   const d=await detail(id),cached=d.state.taskreceipts?.[requestKey];
   if(d.state.dispatchrun!==dispatch)throw new Problem(409,'Stale workflow assignment');
   if(task==='snapshot')return {draftId:id,runId:dispatch,task,cursor:assignment.cursor,args:assignment.args,requestId:assignment.requestId,result:{ok:true,...await taskSnapshot(d)}};
   if(cached){if(cached.identity!==identity)throw new Problem(409,'Task request ID was reused with different inputs');return {draftId:id,runId:dispatch,task,cursor:assignment.cursor,args:assignment.args,requestId:assignment.requestId,result:cached.result};}
   if(d.status==='done')throw new Problem(409,'Job is already finished');
   const label=assignment.label||task;
   const taskActivity={task,label,sceneId:assignment.args?.sceneId,round:assignment.args?.round,started:Date.now(),status:'running'};
   await writeJob(id,"stage=?,state=JSON_SET(JSON_INSERT(state,'$.taskactivity',JSON_OBJECT()),CONCAT('$.taskactivity.',?),CAST(? AS JSON))",[label,requestKey,JSON.stringify(taskActivity)]);await logEvent(id,'n8n',label+(assignment.args?.sceneId?' · '+assignment.args.sceneId:''));
   let result:any;
   try{
    const stage=taskStage(task),instructions=stage?await stageInstructionKey(stage,videoSubject(d)):undefined;
    if(stage&&['creative','qa','art','media'].includes(stage))await requireDependencies(d,stage);
    result={ok:true,...await perform(d,task,assignment.args||{})};
    if(stage&&instructions!==await stageInstructionKey(stage,videoSubject(d)))throw new Problem(409,'Task instructions changed during execution; the result is not certified');
    const completed=completedBy[task];
    if(completed){const current=await detail(id);await checkpoint(id,'stepkeys',{...current.state.stepkeys,[completed]:await stepKey(current,completed)});}
   }catch(error){
    if(error instanceof RangeRenderError){await checkpoint(id,'runtimeFailure',{scenes:error.scenes,from:error.from,to:error.to,message:error.message});result={ok:false,kind:'render',scenes:error.scenes,message:error.message};}
    else {const e=error as Error&{retryAt?:number;model?:string};if(e.name==='AgentQuotaError')await checkpoint(id,'quota',{retryAt:e.retryAt??null,model:e.model});result={ok:false,kind:e.name==='AgentQuotaError'?'quota':e.name==='EditScopeError'?'revision':'task',message:e.message,retryAt:e.retryAt,model:e.model};}
   }
   await writeJob(id,"state=JSON_SET(state,CONCAT('$.taskreceipts.',?),CAST(? AS JSON),CONCAT('$.taskactivity.',?),CAST(? AS JSON))",[requestKey,JSON.stringify({identity,result}),requestKey,JSON.stringify({...taskActivity,status:result.ok?'done':'failed',finished:Date.now()})]);
   return {draftId:id,runId:dispatch,task,cursor:assignment.cursor,args:assignment.args,requestId:assignment.requestId,result};
  }finally{activeTasks.delete(lock);}
 },undefined,task,dispatch,requestKey);
}
