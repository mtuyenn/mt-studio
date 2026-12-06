import assert from 'node:assert/strict';
import {advance,executionDisposition} from '../../../../workflows/video-controller.mjs';
import {buildWorkflows} from '../../../../scripts/video-workflow.mjs';
import {taskNames} from '../src/jobs/tasks';

const workflow=buildWorkflows().get('n8n-video-generation.json')!;
const code=workflow.nodes.find((n:any)=>n.type==='n8n-nodes-base.code')!.parameters.jsCode;
const execute=(items:any[])=>new Function('$input',code)({all:()=>items});
assert.deepEqual(new Set(workflow.nodes.filter((n:any)=>n.id.startsWith('task-')).map((n:any)=>n.id.slice(5))),new Set(taskNames));
const scenes=Array.from({length:7},(_,i)=>'scene-'+i);
const snapshot={status:'running',format:'video',completed:{},concurrency:3,request:false,preservedArt:false,retainedCut:false,runtimeRecovery:false,sources:[1,2],scenes:[],creativeRepairs:0,sourceRepairs:0,runtimeRepairs:0,postRepairs:0,imageScenes:[],rounds:[]};
async function drive(mode:string,initial:any=snapshot){
 let queue=execute([{json:{claimed:true,draftId:'fixture',runId:'fixture-run',executionId:'fixture-'+mode}}]);
 const calls:any[]=[];let creative=0,source=0,visual=0,max=0,active=0,busy=false;
 let stopped:any,exported=false;
 for(let turn=0;queue.length;turn++){
  assert.ok(turn<100,'workflow must reach a bounded result');
  assert.ok(JSON.stringify(queue[0].json.cursor).length<50000,'cursor must not recursively retain previous cursors');
  assert.ok(queue.length<=3,'n8n emits at most the configured number of simultaneous tasks');
  const responses=await Promise.all(queue.map(async({json}:any)=>{
   const {task,args}=json;calls.push({task,args,requestId:json.requestId});
   let result:any={ok:true};
   if(task==='snapshot')result={ok:true,...structuredClone(initial)};
   if(task==='reference.list')result.names=['one.mp4','two.mp4','three.mp4'];
   if(task==='creative.review')result={ok:true,pass:++creative>1,repairCount:creative-1,finding:{storyIssues:[{sceneId:'scene-0'}]}};
   if(task==='source.review')result={ok:true,pass:mode!=='source-exhaustion'&&++source>1,issues:['fixture']};
   if(task==='source.commit')result.scenes=scenes;
   if(task==='source.read'&&args.sourceId===2&&!busy){busy=true;result={ok:false,kind:'busy',message:'in-flight'};}
   if(task==='scene.generate'){
    max=Math.max(max,++active);await new Promise(r=>setTimeout(r,2));active--;result.compiled=args.sceneId!=='scene-0';
    if(mode==='quota')result={ok:false,kind:'quota',message:'fixture quota'};
   }
   if(task==='scene.repair-code')result.compiled=true;
   if(task==='scene.audit')result={ok:true,pass:true,corrections:0};
   if(task==='visual.review'){
    visual++;result=mode.startsWith('runtime')&&(visual===1||(mode==='runtime-three-scenes'&&visual<=3))?{ok:false,kind:'render',scenes:['scene-'+visual],message:'fixture runtime'}:{ok:true,pass:mode.startsWith('recovery-')||mode!=='rough-exhaustion'&&visual>1,key:'encoded-fixture',issues:[],rounds:mode==='rough-exhaustion'?2:0};
   }
   if(task==='runtime.audit')result={ok:true,pass:mode!=='runtime-audit-fail'};
   if(task==='repair.reserve')result={ok:true,round:1,caption:false};
   if(['repair.direction','repair.fidelity','repair.delivery-review'].includes(task))result={ok:true,pass:true,scenes:['scene-1','scene-2'],sourceCorrections:0,deliveryCorrections:0};
   if(task==='repair.scene-audit')result={ok:true,pass:true};
   if(task==='repair.recovery-review')result={ok:true,pass:false,hasProposal:true};
   if(task==='repair.recovery-validate')result={ok:true,compatible:mode==='recovery-valid'};
   if(task==='repair.recovery-commit'||task==='repair.recovery-reject')initial={...initial,rounds:[],retainedCut:true};
   if(task==='job.stop')stopped=args;
   if(task==='export')exported=true;
   return {json:{...json,result}};
  }));
  queue=execute(responses);
 }
 return {calls,max,stopped,exported};
}
const normal=await drive('normal');
assert.equal(normal.max,3,'artist calls actually overlap in each emitted n8n batch');
assert.equal(normal.exported,true);assert.equal(normal.stopped,undefined);
assert.equal(normal.calls.filter(c=>c.task==='creative.repair-story').length,1);
assert.equal(normal.calls.filter(c=>c.task==='source.repair').length,1);
assert.deepEqual(normal.calls.filter(c=>c.task==='repair.scene-art').map(c=>c.args.sceneId),['scene-1','scene-2']);
assert.equal(normal.calls.filter(c=>c.task==='scene.generate').length,7);
assert.deepEqual(normal.calls.filter(c=>c.task==='reference.read').map(c=>c.args.referenceName),['one.mp4','two.mp4','three.mp4']);
assert.equal((await drive('quota')).stopped.reason,'quota');
const exhausted=await drive('source-exhaustion');
assert.equal(exhausted.exported,false);assert.equal(exhausted.calls.filter(c=>c.task==='source.repair').length,2);
const rough=await drive('rough-exhaustion');assert.equal(rough.exported,false);assert.equal(rough.calls.some(c=>c.task==='repair.reserve'),false);
const runtime=await drive('runtime');
assert.deepEqual(runtime.calls.filter(c=>c.task.startsWith('runtime.')).map(c=>c.task),['runtime.propose','runtime.audit','runtime.apply']);
const badRuntime=await drive('runtime-audit-fail');assert.equal(badRuntime.exported,false);assert.equal(badRuntime.stopped.reason,'runtime-repair-exhaustion');assert.equal(badRuntime.calls.filter(c=>c.task==='runtime.propose').length,2);
const severalRuntime=await drive('runtime-three-scenes');assert.equal(severalRuntime.exported,true);assert.equal(severalRuntime.calls.filter(c=>c.task==='runtime.propose').length,3,'runtime proposal limits apply per affected scene');
const resumed=await drive('resume',{...snapshot,completed:{evidence:true,creative:true,qa:true,art:true,media:true},retainedCut:true,scenes});
assert.equal(resumed.calls.some(c=>c.task==='creative.develop'||c.task==='scene.generate'),false);
assert.equal(resumed.exported,true);
const assembled=await drive('assembled',{...snapshot,assembledRepair:true,scenes});
assert.equal(assembled.calls.some(c=>c.task==='source.read'||c.task==='creative.develop'),false,'an assembled repair resumes at encoded review even when authoring keys changed');
assert.equal(advance([{json:{claimed:false}}]).length,0);
for(const mode of ['recovery-valid','recovery-rejected']){
 const recovery=await drive(mode,{...snapshot,completed:{evidence:true,creative:true,qa:true,art:true,media:true},scenes,rounds:[{number:1,status:'directed',legacy:true,hasProposal:true}]});
 assert.deepEqual(recovery.calls.filter(c=>c.task.startsWith('repair.recovery-')).map(c=>c.task),['repair.recovery-review','repair.recovery-validate',mode==='recovery-valid'?'repair.recovery-commit':'repair.recovery-reject']);
 assert.equal(recovery.exported,true);
}
const crash={execution:{id:'execution-fixture',error:{name:'WorkflowCrashedError',message:'Interrupted'}}};
assert.equal(executionDisposition(crash,{found:true,recoveries:0})[0].json.action,'requeue');
assert.equal(executionDisposition(crash,{found:true,recoveries:1})[0].json.action,'requeue');
assert.equal(executionDisposition(crash,{found:true,recoveries:2})[0].json.action,'fail');
assert.equal(executionDisposition({execution:{...crash.execution,error:{name:'NodeApiError'}}},{found:true,recoveries:0})[0].json.action,'fail');
assert.deepEqual(executionDisposition(crash,{found:false}),[]);
assert.equal(executionDisposition({execution:{id:'long-error',error:{message:'x'.repeat(5000)}}},{found:true,recoveries:0})[0].json.message.length,3900);
console.log('PASS generated n8n controller: bounded parallel batches, busy replay, QA/repair branches, split checkpoint recovery, crash retry budget, quota stop and resume. HTTP/model outcomes are fixtures; this is not an n8n engine or visual-quality test.');
