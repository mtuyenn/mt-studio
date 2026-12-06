import {AsyncLocalStorage} from 'node:async_hooks';
import {db,rows,Problem} from '../config/db';
type ActivityItem={label:string;started:number;finished?:number;elapsedMs:number;status:string;reason:string;error?:string};
type ActivityGroup={users:number;active:Map<string,ActivityItem>;writes:Promise<void>;failure?:ActivityItem};
const activityGroups=new Map<string,ActivityGroup>();
const context=new AsyncLocalStorage<{
 id:string;run:string;dispatch?:string;stage?:string;taskKey?:string;signal?:AbortSignal;abort:(reason:unknown)=>void;activity:ActivityGroup
}>();
const workers=new Map<string,Set<AbortController>>();
const completions=new Map<string,Set<Promise<void>>>();
export function hasActiveWork(){return workers.size>0;}
export async function drainJob(id:string,run:string){await Promise.all([...(completions.get(id+':'+run)||[])]);}
export function cancelJob(id:string,run:string){
 for(const controller of workers.get(id+':'+run)||[])controller.abort(Error('Đã dừng theo yêu cầu người dùng'));
}
// Worker writes must still belong to the run which requested the AI result.
export async function writeJob(id:string,assignment:string,values:unknown[]){
 const active=context.getStore();
 active?.signal?.throwIfAborted();
 if(active&&active.id!==id){const error=new Problem(409,'Sai bản nháp của lượt xử lý');active.abort(error);throw error;}
 const guard=active?" AND state->>'$.run'=?"+(active.dispatch?" AND state->>'$.dispatchrun'=?":''):'';
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const [result]=await Promise.race([db.query<import('mysql2').ResultSetHeader>(
   'UPDATE jobs SET '+assignment+' WHERE draft_id=?'+guard,
   [...values,id,...(active?[active.run,...(active.dispatch?[active.dispatch]:[])]:[])]),
   new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Problem(503,'Không ghi được checkpoint trong 10 giây; đã dừng tác vụ để tránh tốn thêm quota.')),10000);timer.unref();})]);
  if(active&&!result.affectedRows)throw new Problem(409,'Lượt xử lý đã được thay thế');
 }catch(error){active?.abort(error);throw error;}
 finally{clearTimeout(timer);}
}
export function jobSignal(){return context.getStore()?.signal;}
export function jobDispatch(){return context.getStore()?.dispatch;}
export async function agentSignal(id:string,fields:Record<string,unknown>){
 const c=context.getStore();if(!c?.stage)return;
 if(!/^call[a-f0-9]+$/.test(id))throw Error('Invalid agent activity ID');
 await writeJob(c.id,"state=JSON_SET(JSON_INSERT(state,'$.agents',JSON_OBJECT()),CONCAT('$.agents.',?),CAST(? AS JSON))",[id,JSON.stringify({...fields,id,taskKey:c.taskKey,stage:c.stage,run:c.run,dispatch:c.dispatch})]);
}
export async function clearAgentSignal(id:string){
 const c=context.getStore();if(!c?.stage)return;
 await writeJob(c.id,"state=JSON_REMOVE(state,CONCAT('$.agents.',?))",[id]);
}
export interface AgentProcessExit {
 pid?:number;
 code:number|null;
 signal:NodeJS.Signals|null;
 elapsedMs:number;
 resultStatus?:string;
 termination?:'worker-abort'|'worker-timeout'|'child-exit';
}
export async function recordModelAttempt(attempt:{model:string;started:number;elapsedMs:number;outcome:string;usage?:Record<string,number>;processExit?:AgentProcessExit;input?:{jsonBytes:number;instructionBytes:number;images:number;documents:number}}){
 const c=context.getStore();
 if(!c?.stage)return;
 const modelUsage={stage:c.stage,taskKey:c.taskKey,run:c.run,dispatch:c.dispatch,...attempt};
 const message=`${attempt.model} · ${Math.round(attempt.elapsedMs/1000)} giây · ${attempt.outcome}`+(attempt.usage?.total_tokens===undefined?'':` · ${attempt.usage.total_tokens} token`);
 const event={agent:'Đo lượt AI',message,created:new Date().toISOString(),modelUsage};
 await writeJob(c.id,"events=JSON_ARRAY_APPEND(COALESCE(events,JSON_ARRAY()),'$',CAST(? AS JSON))",[JSON.stringify(event)]);
}
export async function withJob<T>(id:string,run:string|undefined,work:()=>Promise<T>,signal?:AbortSignal,stage?:string,dispatch?:string,taskKey?:string){
 const [job]=await rows<{run:string}>("SELECT state->>'$.run' run FROM jobs WHERE draft_id=?",[id]);
 const owner=run||job?.run,key=id+':'+owner,controller=new AbortController();
 let completed!:()=>void;const completion=new Promise<void>(resolve=>completed=resolve),pending=completions.get(key)||new Set<Promise<void>>();pending.add(completion);completions.set(key,pending);
 const active=workers.get(key)||new Set<AbortController>();active.add(controller);workers.set(key,active);
 const groupKey=key+':'+(dispatch||''),group=activityGroups.get(groupKey)||{users:0,active:new Map<string,ActivityItem>(),writes:Promise.resolve()};
 group.users++;activityGroups.set(groupKey,group);
 const abort=()=>controller.abort(signal?.reason);
 signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 try{
  // Register before the final ownership read: deletion must either drain this
  // worker or have already fenced its run. A late HTTP task cannot start work
  // after cancellation merely because its earlier SELECT was in flight.
  const [current]=await rows<{run:string;dispatch:string}>("SELECT state->>'$.run' run,state->>'$.dispatchrun' dispatch FROM jobs WHERE draft_id=?",[id]);
  if(!current||current.run!==owner||dispatch&&current.dispatch!==dispatch)throw new Problem(409,'Lượt xử lý đã được thay thế');
  controller.signal.throwIfAborted();
  return await context.run({id,run:owner,dispatch,stage,taskKey,signal:controller.signal,abort:reason=>controller.abort(reason),activity:group},async()=>{
   const heartbeat=async()=>{
    let timeout:ReturnType<typeof setTimeout>|undefined;
    try{await Promise.race([writeJob(id,"state=JSON_SET(state,'$.heartbeat',?)",[Date.now()]),new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('Không ghi được heartbeat trong 5 giây')),5000);timeout.unref();})]);}
    finally{clearTimeout(timeout);}
   };
   await heartbeat();
   let pending:Promise<unknown>|undefined,failures=0;
   const timer=setInterval(()=>{
    if(pending||controller.signal.aborted)return;
    pending=heartbeat().then(()=>{failures=0;}).catch(error=>{
     if(error instanceof Problem&&error.status===409||++failures>=3)controller.abort(error);
     else if(!controller.signal.aborted)console.warn('Không cập nhật được tín hiệu tác vụ:',(error as Error).message);
    }).finally(()=>{pending=undefined;});
   },10000);
   timer.unref();
   try{const result=await work();controller.signal.throwIfAborted();return result;}
   finally{clearInterval(timer);await pending;}
  });
 }
 finally{signal?.removeEventListener('abort',abort);active.delete(controller);if(!active.size)workers.delete(key);pending.delete(completion);completed();if(!pending.size)completions.delete(key);if(!--group.users)activityGroups.delete(groupKey);}
}
export async function activity<T>(label:string,progress:number,work:()=>Promise<T>,reason='Thực hiện công đoạn chưa có kết quả hợp lệ'){
 const c=context.getStore(),started=Date.now(),token=crypto.randomUUID();
 const update=async(status:string,error?:string)=>{
  if(!c)return;
  const group=c.activity;
  const item:ActivityItem={label,started,finished:status==='running'?undefined:Date.now(),elapsedMs:Date.now()-started,status,reason,error};
  if(status==='running'){
   if(!group.active.size)group.failure=undefined;
   group.active.set(token,item);
  }else{
   group.active.delete(token);
   if(status==='failed')group.failure=item;
  }
  // Serialize snapshots so a completed parallel worker cannot overwrite another
  // worker that is still active, or hide the failure after in-flight work drains.
  const persist=group.writes.then(async()=>{
   const running=[...group.active.values()].at(-1);
   const current=running?{...running,elapsedMs:Date.now()-running.started}:group.failure||item;
   const displayed={...current,activeCount:group.active.size};
   await writeJob(c.id,"stage=IF(?,COALESCE(state->>'$.phase.label',?),?),progress=GREATEST(progress,?),state=JSON_SET(state,'$.activity',CAST(? AS JSON)),events=JSON_ARRAY_APPEND(COALESCE(events,JSON_ARRAY()),'$',CAST(? AS JSON))",
    [displayed.status==='done',displayed.label,displayed.label,progress,JSON.stringify(displayed),JSON.stringify({agent:status==='running'?'Tiến độ':'Thời gian',message:label+' · '+(status==='running'?reason.replace(/\s+/g,' ').slice(0,220):Math.round(item.elapsedMs/1000)+' giây · '+status),created:new Date().toISOString()})]);
  });
  group.writes=persist.catch(()=>{});
  await persist;
 };
 await update('running');
 try{const result=await work();await update('done');return result;}
 catch(error){await update('failed',(error as Error).message);throw error;}
}
