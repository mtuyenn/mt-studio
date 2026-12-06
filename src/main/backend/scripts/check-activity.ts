import assert from 'node:assert/strict';
import {db,rows} from '../src/config/db';
import {activity,withJob} from '../src/services/activity';
import {progress,checkpoint,logEvent} from '../src/models/studio';
const id=crypto.randomUUID(),run=crypto.randomUUID();
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] stage progress')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,progress,state,events) VALUES (?,'running',60,?,JSON_ARRAY())",[id,JSON.stringify({run})]);
 await withJob(id,run,async()=>{
  const [before]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);
  assert.ok(before.state.heartbeat>0,'a worker announces its start even without an activity label');
  await new Promise(resolve=>setTimeout(resolve,11000));
  const [during]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);
  assert.ok(during.state.heartbeat>before.state.heartbeat,'long AI calls keep a real worker heartbeat');
 });
 const [ended]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);
 await new Promise(resolve=>setTimeout(resolve,11000));
 const [idle]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);
 assert.equal(idle.state.heartbeat,ended.state.heartbeat,'completed workers stop sending heartbeats');
 await withJob(id,run,()=>activity('Đang render',80,async()=>42,'Chưa có đoạn render hợp lệ'));
 await progress(id,'Một cảnh song song vừa hoàn tất',64);
 let [job]=await rows<any>('SELECT progress,state,events FROM jobs WHERE draft_id=?',[id]);
 assert.equal(job.progress,80,'parallel completion must not move percentage backwards');
 assert.equal(job.state.activity.status,'done');assert.ok(job.state.activity.elapsedMs>=0);assert.ok(job.events[0].message.includes('Chưa có đoạn render hợp lệ'));
 await assert.rejects(withJob(id,'stale-run',()=>activity('Kết quả lượt cũ',99,async()=>0)),/thay thế/);
 [job]=await rows<any>('SELECT progress,state FROM jobs WHERE draft_id=?',[id]);assert.equal(job.progress,80);assert.equal(job.state.activity.label,'Đang render');
 await assert.rejects(withJob(id,run,()=>activity('Đang chờ AI review',88,async()=>{throw Error('bounded failure');})),/bounded failure/);
 [job]=await rows<any>('SELECT progress,state FROM jobs WHERE draft_id=?',[id]);assert.equal(job.state.activity.status,'failed');assert.equal(job.state.activity.error,'bounded failure');
 await withJob(id,run,async()=>{
  let releaseFirst!:()=>void,releaseSecond!:()=>void,firstStarted!:()=>void,secondStarted!:()=>void;
  const a=new Promise<void>(r=>firstStarted=r),b=new Promise<void>(r=>secondStarted=r);
  const first=activity('Worker A',80,()=>{firstStarted();return new Promise<void>(r=>releaseFirst=r)});
  await a;
  const second=activity('Worker B',80,()=>{secondStarted();return new Promise<void>(r=>releaseSecond=r)});
  await b;
  releaseSecond();await second;
  const [during]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);
  assert.equal(during.state.activity.label,'Worker A');assert.equal(during.state.activity.status,'running');assert.equal(during.state.activity.activeCount,1);
  releaseFirst();await first;
  const [finished]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);
  assert.equal(finished.state.activity.status,'done');assert.equal(finished.state.activity.activeCount,0);
 });
 await assert.rejects(withJob(id,run,async()=>{
  await checkpoint(id,'valid',true);
  await db.query("UPDATE jobs SET state=JSON_SET(state,'$.run',?) WHERE draft_id=?",[crypto.randomUUID(),id]);
  await assert.rejects(checkpoint(id,'late',true),/thay thế/);
  await assert.rejects(logEvent(id,'stale','late'),/thay thế/);
  await assert.rejects(progress(id,'late',100),/thay thế/);
 }),/thay thế/);
 [job]=await rows<any>('SELECT state,events,progress FROM jobs WHERE draft_id=?',[id]);
 assert.equal(job.state.valid,true);assert.equal(job.state.late,undefined);
 assert.ok(!job.events.some((e:any)=>e.agent==='stale'));assert.notEqual(job.progress,100);
 console.log('PASS actual DB progress stays monotonic; timing/reason/failure recorded; stale activity cannot overwrite this run.');
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
