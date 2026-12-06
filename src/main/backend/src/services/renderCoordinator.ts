import type {RenderSlot} from '../../../../shared/production';
import {AsyncResource} from 'node:async_hooks';

type Request=Omit<RenderSlot,'id'|'enqueuedAt'|'startedAt'|'cancelRequested'> & {signal?:AbortSignal};
type Ticket={view:RenderSlot;signal?:AbortSignal;work:()=>Promise<unknown>;resolve:(value:any)=>void;reject:(error:unknown)=>void;abort:()=>void};

// All video exports in this API process share one FIFO. Waiting here does not
// occupy an AI slot or alter the workflow's stages, checkpoints or repair rules.
export class RenderCoordinator {
 private waiting:Ticket[]=[];
 private active:Ticket|null=null;
 snapshot(){return {limit:1 as const,active:this.active?{...this.active.view,cancelRequested:!!this.active.signal?.aborted}:null,waiting:this.waiting.map(t=>({...t.view}))};}
 run<T>(request:Request,work:()=>Promise<T>):Promise<T>{
  request.signal?.throwIfAborted();
  return new Promise<T>((resolve,reject)=>{
   const {signal,...meta}=request;
   const ticket:Ticket={view:{...meta,id:crypto.randomUUID(),enqueuedAt:Date.now()},signal,work:AsyncResource.bind(work),resolve,reject,abort:()=>{
    const index=this.waiting.indexOf(ticket);
    if(index<0)return; // Keep an active slot until the actual renderer settles.
    this.waiting.splice(index,1);signal?.removeEventListener('abort',ticket.abort);reject(signal?.reason||Error('Đã dừng chờ render'));this.pump();
   }};
   signal?.addEventListener('abort',ticket.abort,{once:true});
   this.waiting.push(ticket);
   if(signal?.aborted)ticket.abort();else this.pump();
  });
 }
 private pump(){
  if(this.active)return;
  const ticket=this.waiting.shift();if(!ticket)return;
  this.active=ticket;ticket.view.startedAt=Date.now();
  void Promise.resolve().then(()=>{ticket.signal?.throwIfAborted();return ticket.work();}).then(value=>{
   ticket.signal?.throwIfAborted();ticket.resolve(value);
  }).catch(ticket.reject).finally(()=>{
   ticket.signal?.removeEventListener('abort',ticket.abort);this.active=null;this.pump();
  });
 }
}
export const videoRenderCoordinator=new RenderCoordinator();
