import {db,rows,Problem,transaction} from '../config/db';
import {backupIfDue,backupRunning} from '../services/backup';
import {cleanAgentWorkspaces} from '../services/agentWorkspaces';
import {cancelJob,hasActiveWork} from '../services/activity';
import {cleanOrphanExports} from '../services/retention';
import {exportStorageIdle} from '../services/exportStorage';
import {cpus} from 'node:os';
import {fingerprint} from '../services/artifacts';
import {syncPublications} from '../services/integrations';

// n8n owns scheduling. This endpoint only atomically leases a queued data record.
export async function claimJob(executionId:string,draftId?:string){
 if(backupRunning)return {claimed:false};
 const cx=await db.getConnection(),lock='studio-global-job-admission';
 let locked=false;
 try{
  const [lease]=await rows<{ok:number}>('SELECT GET_LOCK(?,5) ok',[lock],cx);
  if(!lease.ok)throw Error('Claim request is still running');
  locked=true;await cx.beginTransaction();
  const [owned]=await rows<{draft_id:string;dispatch:string}>("SELECT draft_id,state->>'$.dispatchrun' dispatch FROM jobs WHERE status='running' AND state->>'$.workflowExecutionId'=?",[executionId],cx);
  let result:any;
  if(owned){
   if(draftId&&owned.draft_id!==draftId)throw new Problem(409,'Execution ID already owns a different draft');
   result={claimed:true,draftId:owned.draft_id,runId:owned.dispatch,executionId};
  }else{
   const limit=Number(process.env.STUDIO_JOB_CONCURRENCY||1);
   if(!Number.isInteger(limit)||limit<1||limit>4)throw Error('STUDIO_JOB_CONCURRENCY phải từ 1 đến 4');
   const [running]=await rows<{n:number}>("SELECT COUNT(*) n FROM jobs WHERE status='running'",[],cx);
   if(running.n>=limit){await cx.commit();return {claimed:false};}
   const [job]=await rows<{draft_id:string;run:string}>(
    "SELECT j.draft_id,j.state->>'$.run' run FROM jobs j JOIN drafts d ON d.id=j.draft_id WHERE j.status='queued' AND d.published IS NULL AND d.output->'$.finalized' IS NULL"+(draftId?' AND j.draft_id=?':'')+" ORDER BY d.created,j.draft_id LIMIT 1 FOR UPDATE SKIP LOCKED",draftId?[draftId]:[],cx);
   if(!job)result={claimed:false};
   else{
    const dispatch=crypto.randomUUID(),run=job.run||crypto.randomUUID();
    await cx.query("UPDATE jobs SET status='running',error=NULL,stage='n8n đã nhận quy trình',state=JSON_SET(state,'$.run',?,'$.dispatchrun',?,'$.workflowExecutionId',?,'$.dispatched',?,'$.taskreceipts',JSON_OBJECT(),'$.taskactivity',JSON_OBJECT()) WHERE draft_id=? AND status='queued'",[run,dispatch,executionId,Date.now(),job.draft_id]);
    result={claimed:true,draftId:job.draft_id,runId:dispatch,executionId};
   }
  }
  await cx.commit();return result;
 }catch(error){await cx.rollback();throw error;}
 finally{try{if(locked)await cx.query('SELECT RELEASE_LOCK(?)',[lock]);}finally{cx.release();}}
}
export async function executionState(executionId:string){
 const [job]=await rows<{recoveries:number}>("SELECT COALESCE(state->>'$.dispatchrecoveries',0) recoveries FROM jobs WHERE status='running' AND state->>'$.workflowExecutionId'=?",[executionId]);
 return job?{found:true,recoveries:Number(job.recoveries)}:{found:false};
}
export async function completeExecution(executionId:string,action:'fail'|'requeue',message:string){
 const result=await transaction(async cx=>{
  const [job]=await rows<{draft_id:string;run:string}>("SELECT draft_id,state->>'$.run' run FROM jobs WHERE status='running' AND state->>'$.workflowExecutionId'=? FOR UPDATE",[executionId],cx);
  if(!job)return {updated:0};
  await cx.query("UPDATE jobs SET status=?,stage=?,error=?,state=JSON_SET(state,'$.dispatchrun',?,'$.stopreason',?,'$.dispatchrecoveries',COALESCE(CAST(state->>'$.dispatchrecoveries' AS UNSIGNED),0)+?) WHERE draft_id=?",[action==='requeue'?'queued':'failed',action==='requeue'?'Chờ n8n tiếp tục từ checkpoint':'n8n đã dừng quy trình',action==='requeue'?null:message.slice(0,2000),crypto.randomUUID(),action==='requeue'?'workflow-interrupted':'workflow-error',action==='requeue'?1:0,job.draft_id]);
  cancelJob(job.draft_id,job.run);
  return {updated:1};
 });
 return {updated:result.updated};
}
export async function startMaintenance(){
 let stopped=false,checking=false;
 const idle=async()=>!hasActiveWork()&&exportStorageIdle()&&!(await rows("SELECT draft_id FROM jobs WHERE status IN ('running','queued') LIMIT 1")).length;
 const cpuTime=()=>cpus().reduce((sum,cpu)=>({idle:sum.idle+cpu.times.idle,total:sum.total+Object.values(cpu.times).reduce((a,b)=>a+b,0)}),{idle:0,total:0});
 const sweep=async()=>{
  if(stopped||checking)return;
  checking=true;
  try{
   if(!await idle())return;
   const before=cpuTime();await new Promise<void>(resolve=>setTimeout(resolve,1000));
   if(stopped)return;
   const after=cpuTime(),total=after.total-before.total,idleTime=after.idle-before.idle;
   if(total<=0||idleTime<0||idleTime>total||idleTime<=total*.8||!await idle())return;
   if(!stopped&&await idle())await cleanOrphanExports();
   if(!stopped&&await idle())await cleanAgentWorkspaces();
   if(!stopped&&await idle())await backupIfDue();
  }catch(error){console.error('Idle maintenance',error);}
  finally{checking=false;}
 };
 void sweep();
 const timer=setInterval(()=>void sweep(),30*60*1000);
 let watching=false;
 const watchdog=setInterval(()=>{
  if(watching||stopped||backupRunning)return;
  watching=true;void expireLostWorkers().catch(e=>console.error('Job watchdog:',e.message)).finally(()=>{watching=false;});
 },15000);
 // One batched read per five minutes for all scheduled channels; never sends posts.
 const publications=setInterval(()=>{if(!stopped)void syncPublications().catch(e=>console.error('Đối soát lịch đăng:',e.message));},5*60*1000);
 return ()=>{stopped=true;clearInterval(timer);clearInterval(watchdog);clearInterval(publications);};
}

export async function expireLostWorkers(now=Date.now()){
 const cutoff=now-90000;
 const lost=await rows<{draft_id:string;state:any}>("SELECT draft_id,state FROM jobs WHERE status='running' AND CAST(COALESCE(state->>'$.dispatched',0) AS UNSIGNED)>0 AND GREATEST(CAST(COALESCE(state->>'$.heartbeat',0) AS UNSIGNED),CAST(state->>'$.dispatched' AS UNSIGNED))<?",[cutoff]);
 for(const job of lost){
  const [changed]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs SET status='failed',stage='Đã dừng vì worker mất kết nối',error='Không nhận được tín hiệu worker trong 90 giây. Checkpoint được giữ; chỉ tiếp tục khi bạn yêu cầu.',state=JSON_SET(state,'$.run',?,'$.dispatchrun',?,'$.stopreason','worker-lost') WHERE draft_id=? AND status='running' AND state->>'$.run'=? AND state->>'$.dispatchrun'=? AND GREATEST(CAST(COALESCE(state->>'$.heartbeat',0) AS UNSIGNED),CAST(state->>'$.dispatched' AS UNSIGNED))<?",[crypto.randomUUID(),crypto.randomUUID(),job.draft_id,job.state.run,job.state.dispatchrun,cutoff]);
  if(changed.affectedRows)cancelJob(job.draft_id,job.state.run);
 }
 return lost.length;
}
