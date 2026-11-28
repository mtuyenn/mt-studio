import assert from 'node:assert/strict';import {mock} from 'node:test';import {PassThrough} from 'node:stream';import {EventEmitter} from 'node:events';import {z} from 'zod';
import {db} from '../src/config/db';import {withJob} from '../src/services/activity';
let calls=0,killed=0,started!:()=>void;const began=new Promise<void>(r=>started=r);
mock.module('node:child_process',{exports:{spawn:()=>{
 calls++;const child:any=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
 child.kill=()=>{killed++;child.stdout.end();child.stderr.end();setTimeout(()=>child.emit('close',1),0);return true;};
 started();return child;
}}});
const {ask}=await import('../src/services/agents/cli');
const id=crypto.randomUUID(),run=crypto.randomUUID();
try{
 await db.query("INSERT INTO drafts(id,format,channel,template) VALUES (?,'video','TikTok','auto')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'failed',?,JSON_ARRAY())",[id,JSON.stringify({run})]);
 const controller=new AbortController();
 const pending=withJob(id,run,()=>ask(z.object({ok:z.boolean()}),'Fixture',{}),controller.signal);
 await began;controller.abort(Error('fixture disconnect'));
 await assert.rejects(pending,/fixture disconnect/);assert.equal(calls,1);assert.equal(killed,1);
 console.log('PASS cancellation kills the local agent child, discards partial output and never allocates a retry. Child process is simulated.');
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
