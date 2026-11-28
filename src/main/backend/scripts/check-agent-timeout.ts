import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
let calls=0,mode='recover';
mock.module('node:child_process',{exports:{spawn:()=>{
 const child:any=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
 const count=++calls;
 setTimeout(()=>{
  if(mode==='recover'&&count===2){
   child.stdout.write(JSON.stringify({init:{model:'gemini-3.8-flash-high'}})+'\n');
   child.stdout.write(JSON.stringify({result:{status:'SUCCESS',response:'{"ok":true}'}})+'\n');
   child.stdout.end();child.stderr.end();child.emit('close',0);
  }else{
   child.stderr.write('AGY_ERROR {"reason":"print_timeout","status":"DEADLINE_EXCEEDED"}');
   child.stdout.end();child.stderr.end();child.emit('close',3);
  }
 },10);return child;
}}});
const {ask,AgentTimeoutError}=await import('../src/services/agents/cli');
const {z}=await import('zod');
assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Return JSON',{}),{ok:true});assert.equal(calls,2);
calls=0;mode='always-timeout';
await assert.rejects(ask(z.object({ok:z.boolean()}),'Return JSON',{}),AgentTimeoutError);
assert.equal(calls,2,'timeout retry is bounded; partial output never accepted');
console.log('PASS actual CLI parser retries native timeout once, accepts subsequent complete JSON, stops after two timeouts; child process is simulated.');
