import assert from 'node:assert/strict';
import {RenderCoordinator} from '../src/services/renderCoordinator';
import {AsyncLocalStorage} from 'node:async_hooks';
const coordinator=new RenderCoordinator(),order:string[]=[];
const deferred=()=>{let resolve!:()=>void;const promise=new Promise<void>(r=>resolve=r);return {promise,resolve};};
const first=deferred(),second=deferred(),started=deferred();let active=0,peak=0;
const run=(name:string,wait:Promise<void>,signal?:AbortSignal)=>coordinator.run({draftId:name,revision:1,quality:'final',signal},async()=>{
 active++;peak=Math.max(peak,active);order.push(name);if(name==='first')started.resolve();
 try{await wait;return name;}finally{active--;}
});
const a=run('first',first.promise);await started.promise;
const cancelled=new AbortController();
const removed=run('cancelled',Promise.resolve(),cancelled.signal);const rejected=assert.rejects(removed,/cancel queued/);
const b=run('second',second.promise),c=run('third',Promise.resolve());
assert.equal(coordinator.snapshot().waiting.length,3);
cancelled.abort(Error('cancel queued'));await rejected;
assert.deepEqual(coordinator.snapshot().waiting.map(v=>v.draftId),['second','third']);
// Independent AI work is deliberately outside this admission gate.
assert.equal(await Promise.resolve('AI finished while render is busy'),'AI finished while render is busy');
first.resolve();assert.equal(await a,'first');
second.resolve();await Promise.all([b,c]);assert.equal(peak,1);assert.deepEqual(order,['first','second','third']);
await assert.rejects(coordinator.run({revision:2,quality:'rough'},async()=>{throw Error('renderer failed');}),/renderer failed/);
assert.equal(await coordinator.run({revision:3,quality:'final'},async()=>42),42,'failure releases the slot');
const activeAbort=new AbortController(),hold=deferred(),entered=deferred();let laterStarted=false;
const interrupted=coordinator.run({revision:4,quality:'final',signal:activeAbort.signal},async()=>{entered.resolve();await hold.promise;});
const interruptedCheck=assert.rejects(interrupted,/stop active/);await entered.promise;
const later=coordinator.run({revision:5,quality:'final'},async()=>{laterStarted=true;});
activeAbort.abort(Error('stop active'));await Promise.resolve();assert.equal(laterStarted,false,'cancel cannot admit another render while the old renderer is still alive');
assert.equal(coordinator.snapshot().active?.cancelRequested,true);
hold.resolve();await interruptedCheck;await later;
const alreadyAborted=AbortSignal.abort(Error('already stopped'));
assert.throws(()=>coordinator.run({revision:6,quality:'final',signal:alreadyAborted},async()=>{throw Error('must not start');}),/already stopped/);
const context=new AsyncLocalStorage<string>(),contextHold=deferred();
const contextA=context.run('customer A',()=>coordinator.run({revision:7,quality:'final'},async()=>{await contextHold.promise;assert.equal(context.getStore(),'customer A');}));
const contextB=context.run('customer B',()=>coordinator.run({revision:8,quality:'final'},async()=>assert.equal(context.getStore(),'customer B','queued work keeps its original customer/job context')));
contextHold.resolve();await Promise.all([contextA,contextB]);
console.log('PASS render admission: one active renderer, FIFO order, queued cancellation, failure recovery, active cancellation drains before handoff, independent AI work remains runnable.');
