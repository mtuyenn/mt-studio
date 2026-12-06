// Test driver for the same controller embedded in n8n; production has no local workflow runner.
import {advance} from '../../../../workflows/video-controller.mjs';
import {runDispatchedTask,type TaskName} from '../src/jobs/tasks';
import {db,transaction} from '../src/config/db';
import {detail} from '../src/models/studio';
import {fingerprint} from '../src/services/artifacts';
import {stepKey} from '../src/services/pipelineInputs';
import type {Detail,TimelineState} from '../../../shared/types';

export function repairSceneCheckpoint(d:Detail,round:number,scene:string){return d.state['repairscene'+round+fingerprint(scene).slice(0,24)];}
export async function driveFixtureWorkflow(id:string,options:{stopBefore?:string}={}){
 // These task-level fixtures own their UUID directly. Queue/schedule ownership
 // is exercised separately through the HTTP integration and real n8n server.
 // Never expose a half-prepared fixture to the production scheduler.
 const claim=await transaction(async cx=>{
  const [jobs]=await cx.query<any[]>("SELECT state->>'$.run' run FROM jobs WHERE draft_id=? FOR UPDATE",[id]);
  if(!jobs[0])throw Error('Fixture job is missing');
  const runId=crypto.randomUUID(),executionId='fixture-'+crypto.randomUUID();
  await cx.query("UPDATE jobs SET status='running',error=NULL,state=JSON_SET(state,'$.run',?,'$.dispatchrun',?,'$.workflowExecutionId',?,'$.taskreceipts',JSON_OBJECT()) WHERE draft_id=?",[jobs[0].run||crypto.randomUUID(),runId,executionId,id]);
  return {claimed:true,draftId:id,runId,executionId};
 });
 let assignments=advance([{json:claim}]);
 for(let turn=0;assignments.length;turn++){
  if(turn>=150)throw Error('Fixture workflow did not reach its stop boundary');
  if(assignments[0].json.task===options.stopBefore)return detail(id);
  const replies=await Promise.all(assignments.map(async({json}:any)=>({json:await runDispatchedTask(id,json.task as TaskName,claim.runId!,json)})));
  const stopped=replies.find((r:any)=>r.json.task==='job.stop');
  if(stopped)throw Error(stopped.json.args.message);
  assignments=advance(replies);
 }
 return detail(id);
}
export async function repairFixture(d:Detail,_round:any,_review:any){await driveFixtureWorkflow(d.id,{stopBefore:'visual.review'});return true;}
export async function reviewFixture(id:string){
 const d=await detail(id);
 // These tests start from manually assembled media, rather than running authoring agents.
 if(d.state.timeline&&!d.state.currentcut){
  const stages=d.state.request?['edit']:['evidence','creative','qa','art','media'];
  d.state.stepkeys??={};
  for(const stage of stages){d.state[stage]??=stage==='evidence'?{facts:d.plan?.facts||[],omitted:[]}:true;d.state.stepkeys[stage]=await stepKey(d,stage);}
  await db.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify(d.state),id]);
 }
 return driveFixtureWorkflow(id,{stopBefore:'export'});
}

// A draft-shaped unit fixture is persisted so edits exercise the real task/checkpoint contract.
export async function editFixture(d:Detail,timeline:TimelineState,caption:string,instruction:string,selectedScene?:string,saved?:any){
 let id=saved?.work.fixtureId as string|undefined;
 if(!id){
  id=crypto.randomUUID();
  const output={id:1,number:1,caption,timeline,approved:0,created:new Date().toISOString()};
  const request={...d.state.request,timeline,caption,instruction,selectedScene,expectedRevision:1};
  await db.query('INSERT INTO drafts(id,format,channel,template,output,channel_profile) VALUES (?,?,?,?,?,?)',[id,timeline.format,timeline.channel,timeline.template,JSON.stringify(output),d.channelProfile?JSON.stringify(d.channelProfile):null]);
  await db.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,d.plan?JSON.stringify(d.plan):null,JSON.stringify({run:crypto.randomUUID(),request})]);
  for(const source of d.sources)await db.query('INSERT INTO sources(draft_id,kind,label,media,extracted,analysis) VALUES (?,?,?,?,?,?)',[id,source.kind,source.label,source.media||null,source.extracted||null,source.analysis?JSON.stringify(source.analysis):null]);
  if(saved){saved.work.fixtureId=id;await saved.save();}
 }
 let keep=!!saved;
 try{
  const result=await driveFixtureWorkflow(id,{stopBefore:'visual.review'});
  keep=false;
  return {summary:result.state.edit,caption:result.state.caption,timeline:result.state.timeline};
 }finally{
  if(!keep){await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);}
 }
}
