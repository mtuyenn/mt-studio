import assert from 'node:assert/strict';
import {mock} from 'node:test';
import * as actual from '../src/config/db';
const id=crypto.randomUUID(),run=crypto.randomUUID();let hung=false,writes=0;
mock.module('../src/config/db.ts',{exports:{...actual,rows:async()=>[{run,dispatch:'dispatch'}],db:{query:async()=>{writes++;return hung?new Promise(()=>{}):[{affectedRows:1}];}}}});
const {withJob,writeJob,hasActiveWork}=await import('../src/services/activity');
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
mock.timers.enable({apis:['setTimeout']});
try{
 let entered!:()=>void;const started=new Promise<void>(r=>entered=r);
 const worker=withJob(id,run,async()=>{hung=true;entered();await writeJob(id,'stage=?',['fixture']);},undefined,'fixture','dispatch');
 const failed=assert.rejects(worker,/Không ghi được checkpoint/);
 await started;mock.timers.tick(10000);await flush();
 await failed;assert.equal(hasActiveWork(),false);assert.ok(writes<=3,'a stalled database does not flood new writes or leave a live worker');
 console.log('PASS a hanging checkpoint write has a hard deadline, cancels the owned worker and drains it; no unbounded wait or retry. Database and time are simulated.');
}finally{mock.timers.reset();await actual.db.end();}
