import {AsyncLocalStorage} from 'node:async_hooks';
import {db,rows,Problem} from '../config/db';
type ActivityItem={label:string;started:number;finished?:number;elapsedMs:number;status:string;reason:string;error?:string};
const context=new AsyncLocalStorage<{
 id:string;run:string;signal?:AbortSignal;active:Map<string,ActivityItem>;writes:Promise<void>;failure?:ActivityItem
}>();
// Worker writes must still belong to the run which requested the AI result.
export async function writeJob(id:string,assignment:string,values:unknown[]){
 const active=context.getStore();
 active?.signal?.throwIfAborted();
 if(active&&active.id!==id)throw new Problem(409,'Sai bản nháp của lượt xử lý');
 const guard=active?" AND state->>'$.run'=?":'';
 const [result]=await db.query<import('mysql2').ResultSetHeader>(
  'UPDATE jobs SET '+assignment+' WHERE draft_id=?'+guard,
  [...values,id,...(active?[active.run]:[])]);
 if(active&&!result.affectedRows)throw new Problem(409,'Lượt xử lý đã được thay thế');
}
export function jobSignal(){return context.getStore()?.signal;}
export async function withJob<T>(id:string,run:string|undefined,work:()=>Promise<T>,signal?:AbortSignal){
 const [job]=await rows<{run:string}>("SELECT state->>'$.run' run FROM jobs WHERE draft_id=?",[id]);
 return context.run({id,run:run||job?.run,signal,active:new Map(),writes:Promise.resolve()},work);
}
export async function activity<T>(label:string,progress:number,work:()=>Promise<T>,reason='Thực hiện công đoạn chưa có kết quả hợp lệ'){
 const c=context.getStore(),started=Date.now(),token=crypto.randomUUID();
 const update=async(status:string,error?:string)=>{
  if(!c)return;
  const item:ActivityItem={label,started,finished:status==='running'?undefined:Date.now(),elapsedMs:Date.now()-started,status,reason,error};
  if(status==='running'){
   if(!c.active.size)c.failure=undefined;
   c.active.set(token,item);
  }else{
   c.active.delete(token);
   if(status==='failed')c.failure=item;
  }
  // Serialize snapshots so a completed parallel worker cannot overwrite another
  // worker that is still active, or hide the failure after in-flight work drains.
  const persist=c.writes.then(async()=>{
   const running=[...c.active.values()].at(-1);
   const current=running?{...running,elapsedMs:Date.now()-running.started}:c.failure||item;
   const displayed={...current,activeCount:c.active.size};
   await db.query("UPDATE jobs SET stage=?,progress=GREATEST(progress,?),state=JSON_SET(state,'$.activity',CAST(? AS JSON)),events=JSON_ARRAY_APPEND(COALESCE(events,JSON_ARRAY()),'$',CAST(? AS JSON)) WHERE draft_id=? AND state->>'$.run'=?",
    [displayed.label,progress,JSON.stringify(displayed),JSON.stringify({agent:status==='running'?'Tiến độ':'Thời gian',message:label+' · '+(status==='running'?reason:Math.round(item.elapsedMs/1000)+' giây · '+status),created:new Date().toISOString()}),c.id,c.run]);
  });
  c.writes=persist.catch(()=>{});
  await persist;
 };
 await update('running');
 try{const result=await work();await update('done');return result;}
 catch(error){await update('failed',(error as Error).message);throw error;}
}
