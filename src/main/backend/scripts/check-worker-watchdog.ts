import assert from 'node:assert/strict';
import {mock} from 'node:test';
import * as actual from '../src/config/db';
const prefix='watch_'+crypto.randomUUID().replaceAll('-','').slice(0,12)+'_';
for(const table of ['drafts','jobs'])await actual.db.query('CREATE TABLE '+prefix+table+' LIKE '+table);
const db={query:(q:string,args?:unknown[])=>actual.db.query(q.replace(/\b(drafts|jobs)\b/g,t=>prefix+t),args)};
const rows=async<T>(q:string,args:unknown[]=[])=>{const [r]=await db.query(q,args);return r as T[];};
mock.module('../src/config/db.ts',{exports:{...actual,db,rows}});
const {expireLostWorkers}=await import('../src/jobs/queue');
const ids=[crypto.randomUUID(),crypto.randomUUID()],now=Date.now();
try{
 for(const [i,id] of ids.entries()){
  await db.query("INSERT INTO drafts(id,format,channel,template) VALUES (?,'video','TikTok','auto')",[id]);
  await db.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'running',?,JSON_ARRAY())",[id,JSON.stringify({run:'fixture-'+id,dispatchrun:'dispatch-'+id,dispatched:now-120000,heartbeat:now-(i?5000:120000),editwork:{proposal:{summary:'preserve'}}})]);
 }
 await expireLostWorkers(now);
 const jobs=await rows<any>('SELECT draft_id,status,state,error FROM jobs WHERE draft_id IN (?,?)',ids);
 const lost=jobs.find(j=>j.draft_id===ids[0]),live=jobs.find(j=>j.draft_id===ids[1]);
 assert.equal(lost.status,'failed');assert.equal(lost.state.stopreason,'worker-lost');assert.equal(lost.state.editwork.proposal.summary,'preserve');assert.notEqual(lost.state.run,'fixture-'+ids[0]);
 assert.equal(live.status,'running');assert.equal(live.state.run,'fixture-'+ids[1]);
 console.log('PASS watchdog fences a lost worker and preserves its checkpoint; an active worker is untouched; no automatic AI retry.');
}finally{for(const table of ['jobs','drafts'])await actual.db.query('DROP TABLE '+prefix+table);await actual.db.end();}
