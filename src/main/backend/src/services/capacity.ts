export class Capacity {
 private active=0;
 private waiting:{enter:()=>void;abort:()=>void}[]=[];
 constructor(private readonly limit:number){if(!Number.isInteger(limit)||limit<1||limit>12)throw Error('Giới hạn xử lý không hợp lệ');}
 async run<T>(work:()=>Promise<T>,signal?:AbortSignal):Promise<T>{
  signal?.throwIfAborted();
  await new Promise<void>((resolve,reject)=>{
   const item={enter:()=>{signal?.removeEventListener('abort',item.abort);this.active++;resolve();},abort:()=>{const at=this.waiting.indexOf(item);if(at>=0)this.waiting.splice(at,1);reject(signal?.reason||Error('Đã hủy'));}};
   if(this.active<this.limit)item.enter();else{this.waiting.push(item);signal?.addEventListener('abort',item.abort,{once:true});if(signal?.aborted)item.abort();}
  });
  try{signal?.throwIfAborted();return await work();}finally{this.active--;this.waiting.shift()?.enter();}
 }
}
export const agentCapacity=new Capacity(Number(process.env.STUDIO_AGENT_CONCURRENCY||3));
