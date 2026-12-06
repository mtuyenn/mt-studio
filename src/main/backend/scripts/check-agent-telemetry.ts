import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {z} from 'zod';
import {db,rows} from '../src/config/db';
import {withJob} from '../src/services/activity';
let child:any,kills=0;
mock.module('node:child_process',{exports:{spawn:(_exe:string,args:string[])=>{
 child=new EventEmitter();child.pid=12345;child.stdout=new PassThrough();child.stderr=new PassThrough();
 child.kill=()=>{kills++;child.stdout.end();child.stderr.end();setTimeout(()=>child.emit('close',1),0);return true;};
 setTimeout(()=>child.stdout.write(JSON.stringify({init:{model:args[args.indexOf('--model')+1]}})+'\n'),10);return child;
}}});
const {ask}=await import('../src/services/agents/cli');
const id=crypto.randomUUID(),run=crypto.randomUUID();
try{
 await db.query("INSERT INTO drafts(id,format,channel,template) VALUES (?,'video','TikTok','auto')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'failed',?,JSON_ARRAY())",[id,JSON.stringify({run})]);
 const pending=withJob(id,run,()=>ask(z.object({ok:z.boolean()}),'Fixture',{}),undefined,'scene.audit',undefined,'taskfixture');
 await new Promise(r=>setTimeout(r,150));
 const [active]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);
 const agent:any=Object.values(active.state.agents)[0];assert.equal(agent.pid,12345);assert.equal(agent.taskKey,'taskfixture');assert.ok(agent.deadlineAt>agent.started);
 child.stdout.write(JSON.stringify({step_update:{state:'DONE',tool_name:'read_file',tool_info:{parameters:{Path:'irrelevant.txt'}}}})+'\n');
 await new Promise(r=>setTimeout(r,5200));
 const [updated]=await rows<any>('SELECT state FROM jobs WHERE draft_id=?',[id]);assert.ok((Object.values(updated.state.agents)[0] as any).lastSignal>agent.lastSignal,'provider signals are recorded separately from worker heartbeats');
 child.stdout.end(JSON.stringify({result:{status:'SUCCESS',response:'{"ok":true}'}})+'\n');child.stderr.end();child.emit('close',0);
 assert.deepEqual(await pending,{ok:true});
 const [done]=await rows<any>('SELECT state,events FROM jobs WHERE draft_id=?',[id]);assert.deepEqual(done.state.agents,{});assert.equal(done.events.at(-1).modelUsage.taskKey,'taskfixture');
 const broken=withJob(id,run,()=>ask(z.object({ok:z.boolean()}),'Fixture',{}),undefined,'scene.audit');
 await new Promise(r=>setTimeout(r,100));child.stdout.destroy(Error('fixture broken stream'));
 await assert.rejects(broken,/fixture broken stream/);assert.equal(kills,1,'a broken stdout stream must terminate the child, not leave a paid process running');
 console.log('PASS live provider signal/deadline/PID, task association, cleanup, model attempt receipt and broken-stream child cancellation. Provider is simulated.');
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
