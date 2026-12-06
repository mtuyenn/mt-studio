import {fixtureResponse} from './review-fixture';
import assert from 'node:assert/strict';
import {mock} from 'node:test';
import express from 'express';
import path from 'node:path';
import {mkdir,writeFile,rm,readFile,rmdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {db as actualDB,storage,Problem} from '../src/config/db';
import {advance} from '../../../../workflows/video-controller.mjs';
import {buildWorkflows} from '../../../../scripts/video-workflow.mjs';

const prefix='n8n_'+crypto.randomUUID().replaceAll('-','').slice(0,12)+'_';
console.log('Fixture tables: '+prefix);
const tables=['draft_revisions','publication_attempts','drafts','jobs','sources','skill'];
for(const name of tables)await actualDB.query('CREATE TABLE '+prefix+name+' LIKE '+name);
const sql=(query:string)=>query.replace(/\b(draft_revisions|publication_attempts|drafts|jobs|sources|skill)\b/g,name=>prefix+name);
const db:any={query:(query:string,args?:unknown[])=>actualDB.query(sql(query),args),getConnection:async()=>{
 const cx=await actualDB.getConnection();return {query:(q:string,args?:unknown[])=>cx.query(sql(q),args),beginTransaction:()=>cx.beginTransaction(),commit:()=>cx.commit(),rollback:()=>cx.rollback(),release:()=>cx.release()};
}};
const rows=async<T>(q:string,args:unknown[]=[],cx:any=db):Promise<T[]>=>{const [values]=await cx.query(q,args);return values as T[];};
const transaction=async<T>(fn:(cx:any)=>Promise<T>)=>{const cx=await db.getConnection();try{await cx.beginTransaction();const value=await fn(cx);await cx.commit();return value;}catch(error){await cx.rollback();throw error;}finally{cx.release();}};
const app=express();app.use(express.json({limit:'12mb'}));
const server=app.listen(0,'0.0.0.0');await new Promise<void>(r=>server.once('listening',r));
const port=(server.address() as any).port,origin='http://127.0.0.1:'+port;
mock.module('../src/config/db.ts',{exports:{db,rows,transaction,storage,origin,port,Problem}});
let active=0,maxActive=0,writers=0,storyChecks=0,sourceRepairs=0,visualChecks=0,scenePatches=0;
let interruptSource=false,quota=false;
let failSourceHttp=false,forceLegacyFinding=false,compatibleProposal=true,compatibilityChecks=0;
let holdDirector=false,releaseDirector:(()=>void)|undefined,directorStarted:(()=>void)|undefined,directorWait=Promise.resolve();
function pauseNextDirector(){holdDirector=true;directorWait=new Promise<void>(r=>releaseDirector=r);return new Promise<void>(r=>directorStarted=r);}
const calls:any[]=[];
const sourceText='Khối lượng 2 kg';
const identity={domain:'fixture',concept:'shape',material:'vector',lighting:'even',layout:'center',environment:'blank',motif:'circle',palette:['#112233','#ffffff'],alternatives:[{concept:'a',material:'a',layout:'a',reason:'a'},{concept:'b',material:'b',layout:'b',reason:'b'}],differenceFromRecent:'fixture'};
const copy={angle:'Fixture',title:'Fixture',price:'',cta:'',keywords:[],captions:{TikTok:sourceText,Facebook:sourceText,Threads:sourceText}};
const sceneCode=(id:string)=>`import {AbsoluteFill} from 'remotion';export default function Scene(){return <AbsoluteFill style={{background:'#112233',alignItems:'center',justifyContent:'center'}}><div style={{width:400,height:400,borderRadius:200,background:'#336699'}}/></AbsoluteFill>}/* ${prefix+id} */`;
mock.module('../src/services/agents/cli.ts',{exports:{model:'n8n-task-fixture',ask:async(schema:any,_instructions:string,data:any,_images:any,_docs:any,options:any)=>{
 calls.push(data);
 if(data.instruction==='Fixture explicit scene scope'){
  assert.equal(data.scenes.length,1);assert.ok(data.otherSceneContext.length>0);assert.ok(JSON.parse(options.context.files[0].content).tsx.includes('#336699'));assert.equal(data.scenes[0].tsx,undefined);
  return fixtureResponse(schema,data,{summary:'Scoped scene fixture',edits:[{scene:data.targetScenes[0],replacements:[{search:'#336699',replace:'#336688'}]}]});
 }
 if(data.label==='Fixture layer recovery')return fixtureResponse(schema,data,{size:72});
 if(data.instruction==='Change only the caption for this approval lifecycle regression.')return fixtureResponse(schema,data,{summary:'Fixture caption edit',caption:sourceText+'\nRevision fixture',edits:[]});
 if(data.sampleSeconds)return fixtureResponse(schema,data,{medium:'vector',material:'flat',lighting:'even',composition:'center',environment:'blank',techniques:['contrast'],suitableFor:['fixture'],limitations:['sampled stills only']});
 if(data.text){if(quota)throw Object.assign(Error('fixture quota'),{name:'AgentQuotaError',model:'fixture',retryAt:Date.now()+60000});return fixtureResponse(schema,data,{facts:[{quote:sourceText,category:'fixture'}]});}
 if(data.storySceneRepair)return fixtureResponse(schema,data,[{sceneId:'scene-a',beats:[{durationSeconds:.6}]}]);
 if(data.idea)return fixtureResponse(schema,data,{duplicates:false,reason:'fixture',storyIssues:storyChecks++===0?[{sceneId:'scene-a',reason:'fixture story timing'}]:[]});
 if(data.sourceWordingRepair){if(interruptSource){interruptSource=false;throw Error('fixture interrupted source repair');}sourceRepairs++;return fixtureResponse(schema,data,{copy:{captions:{TikTok:sourceText}},scenes:[]});}
 if(data.proposal&&data.basePlan){compatibilityChecks++;forceLegacyFinding=false;return fixtureResponse(schema,data,{compatible:compatibleProposal,reason:'Fixture preserved proposal assessment'});}
 if(data.brief&&!data.scene&&!data.candidateUnits){
  writers++;
  if(holdDirector){
   holdDirector=false;directorStarted?.();const {jobSignal}=await import('../src/services/activity');const signal=jobSignal();
   await new Promise<void>((resolve,reject)=>{const abort=()=>reject(signal?.reason||Error('Interrupted'));signal?.addEventListener('abort',abort,{once:true});directorWait.then(()=>{signal?.removeEventListener('abort',abort);resolve();});if(signal?.aborted)abort();});
  }
  return fixtureResponse(schema,data,{visualIdentity:identity,artDirection:'Fixture',musicMood:'none',copy:{...copy,captions:{...copy.captions,TikTok:'Khối lượng 3 kg'}},scenes:['a','b','c'].map(letter=>({sceneId:'scene-'+letter,line:'',source:null,visualBrief:'Fixture circle',screenText:[],durationSeconds:.5,backdrop:{color:'#112233',opacity:0,blur:0,panY:0}}))});
 }
 if(data.scenePatch){scenePatches++;return fixtureResponse(schema,data,{replacements:[{search:"background:'#336699'",replace:"background:'#558833'"}]});}
 if(data.scene){maxActive=Math.max(maxActive,++active);await new Promise(r=>setTimeout(r,30));active--;return fixtureResponse(schema,data,{tsx:sceneCode(data.scene.sceneId)});}
 if(data.candidateUnits)return fixtureResponse(schema,data,{pass:true,conditionCoverage:[],issues:[],uncertainty:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[data.sourceUnits[0][0]],result:c.text==='Khối lượng 3 kg'?'mismatch':'supported',reason:'Fixture source comparison'}))});
 if(data.priorReview){visualChecks++;return fixtureResponse(schema,data,{readingCoverage:[],craftReview:{issues:[],observations:[],uncertainty:[]},issues:forceLegacyFinding?[{scene:2,kind:'render',component:'foreground',reason:'Fixture preserved finding'}]:[],uncertainty:[],coverage:['fixture scoped review']});}
 if(data.transcript){visualChecks++;return fixtureResponse(schema,data,{readingCoverage:[],craftReview:{issues:[],observations:[],uncertainty:[]},conditionCoverage:[],issues:visualChecks===1||forceLegacyFinding?[{scene:2,kind:'render',component:'foreground',reason:'Fixture repair at frame '+data.frameCoverage.find((s:any)=>s.scene==='scene-b').frame}]:[],uncertainty:[],coverage:['fixture encoded frames']});}
 if(data.candidateStrings)return fixtureResponse(schema,data,{issues:[]});
 throw Error('Unexpected fixture model task: '+Object.keys(data).join(','));
}}});
const {api}=await import('../src/routes/api');
const {detail}=await import('../src/models/studio');
const {assetsIn,removeUnused,referencedAssets}=await import('../src/services/retention');
const {compositionBundle}=await import('../src/services/render');
const {scenePolicy}=await import('../src/services/adminAccess');
app.use('/studio/render',async(req,res,next)=>{try{if(req.path==='/favicon.ico'){res.sendStatus(204);return;}res.set('Content-Security-Policy',scenePolicy(true)).set('Access-Control-Allow-Origin','*');express.static(await compositionBundle())(req,res,next);}catch(error){next(error);}});
const assignments:{id:string;task:string;run:string;body:any}[]=[];
const dispositions:{executionId:string;action:string}[]=[];let sourceHttpFailures=0;
app.use('/api/internal/jobs/:id/tasks/:task',(req,res,next)=>{assignments.push({id:String(req.params.id),task:String(req.params.task),run:req.get('X-Studio-Run')!,body:structuredClone(req.body)});if(failSourceHttp&&req.params.task==='source.read'){sourceHttpFailures++;res.status(500).json({error:'Fixture HTTP outage'});return;}next();});
app.use('/api/internal/executions/:id/finish',(req,_res,next)=>{dispositions.push({executionId:String(req.params.id),action:req.body.action});next();});
app.use('/api',api);
for(const folder of ['uploads','voice','music','templates'])app.use('/media/'+folder,express.static(path.join(storage,folder),{setHeaders:res=>res.setHeader('Access-Control-Allow-Origin','*')}));
app.use(((error:any,_req:any,res:any,_next:any)=>res.status(error.status||500).json({error:error.message})) as any);
const token=process.env.N8N_STUDIO_TOKEN!;
const request=async(url:string,body:any,run?:string)=>{
 const response=await fetch(origin+'/api'+url,{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':token,...(run?{'X-Studio-Run':run}:{})},body:JSON.stringify(body)});
 const result=await response.json();if(!response.ok)throw Error(response.status+': '+JSON.stringify(result));return result;
};
const taskCalls:any[]=[];
async function drive(id:string,stopBefore?:string){
 const claimBody={executionId:'fixture-'+crypto.randomUUID(),draftId:id};
 const [claim,repeated]=await Promise.all([request('/internal/jobs/claim',claimBody),request('/internal/jobs/claim',claimBody)]);assert.equal(claim.claimed,true);assert.deepEqual(repeated,claim,'claim replay must return the same lease');
 let batch=advance([{json:claim}]);let last:any;
 for(let i=0;batch.length;i++){
  assert.ok(i<100);
  if(batch[0].json.task===stopBefore)return {claim,batch};
  const responses=await Promise.all(batch.map(async({json}:any)=>{
   taskCalls.push(json.task);last=await request('/internal/jobs/'+id+'/tasks/'+json.task,json,json.runId);return {json:last};
  }));
  batch=advance(responses);
 }
 return {claim,last};
}
const ids:string[]=[];const assets:string[]=[];let fixtureFile:string|undefined,runnerDirectory:string|undefined;
let liveN8n:Awaited<ReturnType<typeof import('./n8n-server-fixture').n8nServer>>|undefined;
try{
 const create=async()=>{
  const form=new FormData();form.set('format','video');form.set('channel','TikTok');form.set('channelName','Fixture '+ids.length);form.set('channelPreset','custom');form.set('text',sourceText);
  const response=await fetch(origin+'/api/drafts',{method:'POST',body:form});assert.equal(response.status,202);const {id}=await response.json();ids.push(id);return id;
 };
 if(process.argv.includes('--n8n-lifecycle')){
  const {n8nServer,eventually}=await import('./n8n-server-fixture');
  const completed=async(id:string)=>eventually('job completion '+id,async()=>{const d=await detail(id);if(d.status==='failed')throw Error(d.error+' '+d.state.stopreason);return d.status==='done'?d:undefined;},180000);
  // Prepare actual old-format saved media and a directed proposal. No n8n test
  // trigger is substituted: the published schedule must pick this queued job.
  const legacyId=await create();await drive(legacyId,'repair.fidelity');
  const held=await detail(legacyId),callsBeforeCommit=calls.length;
  const premature=await request('/internal/jobs/'+legacyId+'/tasks/repair.recovery-commit',{requestId:'premature-recovery-commit',args:{round:held.state.repairs.rounds.at(-1).number}},held.state.dispatchrun);
  assert.equal(premature.result.ok,false);assert.match(premature.result.message,/inspect.*first/);
  assert.equal(calls.length,callsBeforeCommit,'commit cannot run review or validation implicitly');
  const legacy=await detail(legacyId),round=legacy.state.repairs.rounds.at(-1);
  assert.equal(round.status,'directed');assert.ok(round.plan);delete round.mode;delete round.binding;delete round.proposalKey;
  forceLegacyFinding=true;
  await db.query("UPDATE jobs SET status='queued',state=? WHERE draft_id=?",[JSON.stringify(legacy.state),legacyId]);
  const offset=assignments.length;
  liveN8n=await n8nServer([...buildWorkflows().values()].reverse(),port);
  const restored=await completed(legacyId);assets.push(restored.export_path!,...assetsIn(restored.output!.timeline));
  const recoveryTasks=assignments.slice(offset).filter(a=>a.id===legacyId&&a.task.startsWith('repair.recovery-')).map(a=>a.task);
  assert.deepEqual(recoveryTasks,['repair.recovery-review','repair.recovery-validate','repair.recovery-commit']);
  assert.equal(compatibilityChecks,1);assert.equal(writers,1,'recovery must retain the original director output');
  console.log('PASS real scheduled n8n: old checkpoint -> encoded QA -> proposal validation -> commit -> scoped repair -> MP4');

  // Reopen the saved old-format candidate in this fixture to exercise the
  // independent negative verdict through the same scheduled recovery graph.
  const rejectionOffset=assignments.length;compatibleProposal=false;forceLegacyFinding=true;
  await db.query("UPDATE jobs SET status='queued',plan=?,state=? WHERE draft_id=?",[JSON.stringify(legacy.plan),JSON.stringify(legacy.state),legacyId]);
  const rejected=await completed(legacyId);assets.push(rejected.export_path!,...assetsIn(rejected.output!.timeline));
  assert.deepEqual(assignments.slice(rejectionOffset).filter(a=>a.id===legacyId&&a.task.startsWith('repair.recovery-')).map(a=>a.task),['repair.recovery-review','repair.recovery-validate','repair.recovery-reject']);
  assert.equal(rejected.state.repairs.rounds.find((r:any)=>r.number===round.number).status,'rejected');assert.equal(compatibilityChecks,2);compatibleProposal=true;
  console.log('PASS real scheduled n8n: incompatible preserved proposal is rejected before continuing');

  failSourceHttp=true;const failureId=await create();
  const failure=await eventually('real error workflow callback',async()=>{const d=await detail(failureId);return d.status==='failed'?d:undefined;});
  failSourceHttp=false;
  assert.equal(sourceHttpFailures,3,'actual HTTP node retries are exhausted before the error trigger');
  assert.equal(failure.state.stopreason,'workflow-error');
  assert.ok(dispositions.some(x=>x.executionId===failure.state.workflowExecutionId&&x.action==='fail'));
  console.log('PASS real n8n Error Trigger -> execution lookup -> n8n fail decision -> backend persisted failure');

  const started=pauseNextDirector();const crashId=await create();
  await Promise.race([started,new Promise((_,reject)=>setTimeout(()=>reject(Error('Director did not start')),90000).unref())]);
  const beforeCrash=await detail(crashId),oldDispatch=beforeCrash.state.dispatchrun;
  assert.ok(beforeCrash.state.evidence);const reads=assignments.filter(a=>a.id===crashId&&a.task==='source.read').length;
  const writerCount=writers;await liveN8n.kill();
  await new Promise(r=>setTimeout(r,4000));
  assert.equal(writers,writerCount,'backend cannot advance the workflow while n8n is down');
  assert.equal((await detail(crashId)).status,'running');
  await liveN8n.restart();
  const recovered=await completed(crashId);assets.push(recovered.export_path!,...assetsIn(recovered.output!.timeline));
  assert.equal(recovered.state.dispatchrecoveries,1);
  assert.notEqual(recovered.state.dispatchrun,oldDispatch);
  assert.ok(dispositions.some(x=>x.executionId===beforeCrash.state.workflowExecutionId&&x.action==='requeue'));
  assert.equal(assignments.filter(a=>a.id===crashId&&a.task==='source.read').length,reads,'committed source checkpoint survives n8n SIGKILL');
  assert.equal(assignments.filter(a=>a.id===crashId&&a.task==='export').length,1,'interruption cannot create duplicate final exports');
  const stale=await fetch(origin+'/api/internal/jobs/'+crashId+'/tasks/snapshot',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':token,'X-Studio-Run':oldDispatch},body:JSON.stringify({requestId:'interrupted-owner'})});
  assert.equal(stale.status,409);
  assert.equal((await request('/internal/executions/'+beforeCrash.state.workflowExecutionId+'/finish',{action:'requeue',message:'Repeated crash callback'})).updated,0,'replayed terminal callback cannot reopen completed work');
  console.log('PASS actual n8n SIGKILL/restart: crash error workflow requeues, checkpoint reused, old owner fenced, one final MP4');
 }else{
 const id=await create();interruptSource=true;
 await drive(id);const failed=await detail(id);assert.equal(failed.status,'failed');assert.match(failed.error!,/fixture interrupted source repair/);assert.equal(writers,1);
 await request('/drafts/'+id+'/retry',{});
 const start=taskCalls.length;
 if(process.argv.includes('--n8n-engine')){
  // Execute the real generated graph in n8n; only model responses are fixtures.
  const workflow=structuredClone(buildWorkflows().get('n8n-video-generation.json')) as any;
  workflow.id='fixture-'+crypto.randomUUID();workflow.settings={executionOrder:'v1',saveDataSuccessExecution:'none',saveDataErrorExecution:'none'};
  const schedule=workflow.nodes.find((n:any)=>n.id==='schedule');schedule.type='n8n-nodes-base.manualTrigger';schedule.typeVersion=1;schedule.parameters={};
  workflow.nodes=workflow.nodes.filter((n:any)=>n.id!=='request');delete workflow.connections['Nhận yêu cầu trực tiếp'];
  for(const node of workflow.nodes)if(node.type==='n8n-nodes-base.httpRequest')node.parameters.url=node.parameters.url.replace('host.docker.internal:4000','host.docker.internal:'+port);
  workflow.nodes.find((n:any)=>n.id==='claim').parameters.jsonBody='={{ {executionId:$execution.id,draftId:'+JSON.stringify(id)+'} }}';
  const dir=path.resolve('../../../workflows/.checks');await mkdir(dir,{recursive:true});fixtureFile=path.join(dir,workflow.id+'.json');await writeFile(fixtureFile,JSON.stringify(workflow));
  runnerDirectory='/tmp/n8n-fixture-'+crypto.randomUUID();
  const docker=async(command:string[])=>new Promise<{code:number|null;output:string}>((resolve,reject)=>{
   const child=spawn('docker',['exec','-e','N8N_RUNNERS_BROKER_PORT=5689','-e','N8N_USER_FOLDER='+runnerDirectory,'marketing-n8n',...command],{windowsHide:true});
   let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);child.once('error',reject);child.once('close',code=>resolve({code,output}));
  });
  const imported=await docker(['n8n','import:workflow','--input=/data/workflows/.checks/'+path.basename(fixtureFile)]);
  if(imported.code!==0)console.log(imported.output.slice(-6000));assert.equal(imported.code,0,'fixture workflow imports into a separate n8n database');
  const execution=await docker(['n8n','execute','--id='+workflow.id,'--rawOutput']);
  if(execution.code!==0||(await detail(id)).status!=='done')console.log(execution.output.slice(-8000));assert.equal(execution.code,0,'real n8n graph must execute successfully');
 }else await drive(id);
 const done=await detail(id);assert.equal(done.status,'done');assert.ok(done.export_path);assets.push(done.export_path!,...assetsIn(done.output!.timeline));
 const fileStatus=await fetch(origin+'/api/drafts/'+id+'/export-status?expectedRevision='+done.output!.id);assert.equal(fileStatus.status,200);assert.equal((await fileStatus.json()).state,'ready');
 assert.equal((await fetch(origin+'/api/drafts/'+id+'/export?expectedRevision='+(done.output!.id-1))).status,409,'a stale browser cannot accidentally download a different saved version');
 assert.equal(writers,1,'checkpoint resume does not recreate the director output');
 assert.equal(sourceRepairs,1);assert.equal(scenePatches,1);assert.ok(maxActive>=2,'assigned scene model calls overlap');
 assert.equal(done.state.repairs.rounds.filter((r:any)=>r.kind==='rough').length,1);
 assert.equal(done.state.repairs.rounds.at(-1).status,'checked');assert.equal(visualChecks,2);
 assert.ok(done.state.cutreview.evidence.files.length);assert.equal(done.state.cutreview.pass,true);
 assert.match(done.state.timeline.tracks.visual[1].tsx,/#558833/);assert.match(done.state.timeline.tracks.visual[0].tsx,/#336699/);
 const currentRun=done.state.dispatchrun;
 const exported=assignments.findLast(a=>a.id===id&&a.task==='export')!;
 const callCount=calls.length;
 assert.equal((await request('/internal/jobs/'+id+'/tasks/export',exported.body,exported.run)).result.done,true);
 const replayed=await detail(id);assert.equal(replayed.output!.id,done.output!.id);assert.deepEqual(replayed.events,done.events);assert.equal(calls.length,callCount,'completed task replay must not invoke the model');
 const receipt=Object.values(done.state.taskreceipts).find((r:any)=>r.result.done) as any;
 assert.ok(receipt);
 const stale=await fetch(origin+'/api/internal/jobs/'+id+'/tasks/source.read',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':token,'X-Studio-Run':crypto.randomUUID()},body:JSON.stringify({requestId:'stale',args:{sourceId:done.sources[0].id}})});assert.equal(stale.status,409);
 const unauthorized=await fetch(origin+'/api/internal/jobs/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({executionId:'unauthorized'})});assert.equal(unauthorized.status,401,'claim requires internal authentication');
 const quotaId=await create();quota=true;await drive(quotaId);quota=false;
 const quotaJob=await detail(quotaId);assert.equal(quotaJob.state.stopreason,'quota');assert.equal(quotaJob.status,'failed');
 const retryQuota=await fetch(origin+'/api/drafts/'+quotaId+'/retry',{method:'POST'});assert.equal(retryQuota.status,429);
 const beforeApproval=await detail(id);
 const accepted=await request('/drafts/'+id+'/approve',{expectedRevision:beforeApproval.output!.id});
 assert.equal(accepted.output.approved,true);assert.equal(accepted.output.finalized,undefined);assert.deepEqual(accepted.sources,beforeApproval.sources);assert.deepEqual(accepted.plan,beforeApproval.plan);assert.deepEqual(accepted.state,beforeApproval.state);
 const statusResponse=await fetch(origin+'/api/drafts/'+id+'/status');assert.equal(statusResponse.status,200);assert.deepEqual(await statusResponse.json(),{revision:accepted.output.id,approved:true,status:'done',published:null,publishing:null,layerEdit:null,jobRun:`${accepted.state.run||''}:${accepted.state.dispatchrun||''}`});
 await request('/drafts/'+id+'/chat-edit',{expectedRevision:accepted.output.id,caption:accepted.output.caption,timeline:accepted.output.timeline,instruction:'Change only the caption for this approval lifecycle regression.'});
 const queuedEdit=await detail(id);assert.equal(queuedEdit.state.request.reference?.file,accepted.state.currentcut.file,'editing a retained cut keeps its exact MP4 reference');assert.equal(queuedEdit.state.request.reference?.hash,accepted.state.currentcut.encodedHash);
 const unsafeDispatch=await fetch(origin+'/api/drafts/'+id+'/dispatch',{method:'POST'});assert.equal(unsafeDispatch.status,409,'an active requested revision cannot publish the old approved head');
 await drive(id);
 const revised=await detail(id);assert.equal(revised.status,'done');assert.notEqual(revised.output!.id,accepted.output.id);assert.equal(revised.output!.approved,0);assert.equal(revised.output!.caption,sourceText+'\nRevision fixture');assert.deepEqual(revised.output!.timeline,accepted.output.timeline);assert.deepEqual(revised.sources,accepted.sources);
 assert.equal((await fetch(origin+'/api/drafts/'+id+'/dispatch',{method:'POST'})).status,409,'the completed revision requires fresh approval');
 console.log('PASS Studio approval retains the editable project, exposes lightweight approval status, executes a requested edit through the actual worker/controller to a new unapproved revision, and blocks posting until that revision is complete and approved.');
 const layerTimeline=structuredClone(revised.output!.timeline),layer={id:crypto.randomUUID(),scene:layerTimeline.tracks.visual[0].scene,label:'Fixture layer recovery',text:'Fixture',size:55,start:0,duration:8,offset:0};
 layerTimeline.tracks.text.push(layer);
 const layerRequest={requestId:crypto.randomUUID(),track:'text',expectedRevision:revised.output!.id,clip:layer,timeline:layerTimeline,caption:revised.output!.caption,instruction:'Fixture resize'};
 const layerResponse=await fetch(origin+'/api/drafts/'+id+'/layer-edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(layerRequest)});assert.equal(layerResponse.status,202);
 await drive(id);const layerDone=await detail(id);assert.equal(layerDone.status,'done');assert.equal(layerDone.output!.id,revised.output!.id);assert.equal(layerDone.state.layeredit.result.patch.size,72);
 console.log('PASS actual production layer-edit HTTP route queues, runs through worker/controller and retains its result without changing the saved version.');
 const scopeRequest={expectedRevision:layerDone.output!.id,caption:layerDone.output!.caption,timeline:layerDone.output!.timeline,instruction:'Fixture explicit scene scope',targetScenes:['missing']};
 const invalidScope=await fetch(origin+'/api/drafts/'+id+'/chat-edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(scopeRequest)});assert.equal(invalidScope.status,400);assert.equal((await detail(id)).status,'done');
 const scopeScene=scopeRequest.timeline.tracks.visual[0].scene;await request('/drafts/'+id+'/chat-edit',{...scopeRequest,targetScenes:[scopeScene]});await drive(id);
 const scopedDone=await detail(id);assert.equal(scopedDone.status,'done');assert.deepEqual(scopedDone.state.request.targetScenes,[scopeScene]);assert.match(scopedDone.output!.timeline.tracks.visual[0].tsx!,/#336688/);assert.deepEqual(scopedDone.output!.timeline.tracks.visual.slice(1),scopeRequest.timeline.tracks.visual.slice(1));assets.push(scopedDone.export_path!);
 console.log('PASS explicit scene scope through the actual HTTP route: invalid IDs reject before queueing, only selected code reaches the model and other scenes survive unchanged.');
 assert.ok(process.argv.includes('--n8n-engine')||!taskCalls.slice(start).includes('creative.develop'));
 console.log('PASS '+(process.argv.includes('--n8n-engine')?'real n8n graph + ':'generated n8n controller + ')+'real HTTP/MySQL/Remotion/FFmpeg: source QA interruption/resume, concurrent scene assignments, one scoped visual repair, encoded-review gate, final MP4, stale lease rejection, authenticated claim and quota stop. Gemini responses are fixtures, not a visual-quality assessment.');
 }
}catch(error){if(liveN8n)console.log((await liveN8n.logs()).slice(-7000));throw error;
}finally{
 releaseDirector?.();
 try{
 await liveN8n?.cleanup();
 for(const id of ids){
  const fixture=await detail(id).catch((error:any)=>{if(error.status!==404)throw error;return null;});
  if(fixture)assets.push(...(fixture.export_path?[fixture.export_path]:[]),...assetsIn(fixture.output?.timeline),...assetsIn(fixture.state.timeline),...fixture.sources.flatMap(source=>source.media?[source.media]:[]));
  // CREATE TABLE LIKE fixtures have no foreign keys: remove their historical
  // references before collecting files, rather than waiting for DROP TABLE.
  await db.query('DELETE FROM draft_revisions WHERE draft_id=?',[id]);await db.query('DELETE FROM publication_attempts WHERE draft_id=?',[id]);
  await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);const dir=path.resolve(storage,'roughcuts',id);assert.equal(path.dirname(dir),path.resolve(storage,'roughcuts'));await rm(dir,{recursive:true,force:true});
 }
 const liveReferences=await referencedAssets({},actualDB);
 await removeUnused(assets.filter(value=>{
  const file=path.resolve(value.startsWith('/media/')?path.join(storage,value.slice(7)):value);
  const key=process.platform==='win32'?file.toLowerCase():file;
  return ![...liveReferences].some(ref=>key===ref||key+'.json'===ref||key.startsWith(ref+path.sep));
 }));
 if(fixtureFile){await rm(fixtureFile,{force:true});await rmdir(path.dirname(fixtureFile)).catch((error:NodeJS.ErrnoException)=>{if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(error.code||''))throw error;});}
 if(runnerDirectory){
  assert.match(runnerDirectory,/^\/tmp\/n8n-fixture-[a-f0-9-]+$/);
  const cleanup=spawn('docker',['exec','marketing-n8n','node','-e','const fs=require("fs"),path=require("path"),p=process.argv[1];if(path.dirname(p)!=="/tmp"||!path.basename(p).startsWith("n8n-fixture-"))throw Error("Unsafe fixture path");fs.rmSync(p,{recursive:true,force:true});',runnerDirectory],{windowsHide:true,stdio:'inherit'});
  await new Promise<void>((resolve,reject)=>{cleanup.once('error',reject);cleanup.once('close',code=>code===0?resolve():reject(Error('n8n fixture cleanup failed')));});
 }
 }finally{
  await new Promise<void>(r=>server.close(()=>r()));
  try{for(const name of tables)await actualDB.query('DROP TABLE '+prefix+name);}
  finally{await actualDB.end();}
 }
}
