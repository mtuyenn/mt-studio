import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
const generatedScene='export default function Scene(){\n return <div title="Fixture" />;\n}';
let calls=0,mode='recover',exhaustBudget:undefined|(()=>void);const models:string[]=[];
const replacements=[{search:'<Img />',replace:'<svg viewBox="0 0 100 100" />'}];
mock.module('node:child_process',{exports:{spawn:(_exe:string,args:string[])=>{
 if(!mode.startsWith('structured'))assert.equal(args.indexOf('--json-schema'),-1,'semantic JSON responses retain the explicit review schema in the prompt instead of native constrained defaults');
 const child:any=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
 const count=++calls;
 models.push(args[args.indexOf('--model')+1]);
 setTimeout(()=>{
  if(mode==='terminated'){
   child.stdout.end();child.stderr.end();child.emit('close',null,'SIGTERM');
  }else if(mode==='opaque-exit'){
   child.stdout.end();child.stderr.end();child.emit('close',4294967295,null);
  }else if(mode==='quota'||mode==='quota-clean-exit'){
   child.stdout.end(JSON.stringify({result:{status:'ERROR',error:{status:'RESOURCE_EXHAUSTED',message:'Individual quota reached. Resets in 1h2m3s.'}}})+'\n');child.stderr.end();child.emit('close',mode==='quota'?3:0);
  }else if(mode==='unavailable'){
   child.stdout.end(JSON.stringify({result:{status:'ERROR',error:{status:'UNAVAILABLE',message:'fixture service outage'}}})+'\n');child.stderr.end();child.emit('close',1,null);
  }else if(mode==='structured'||mode==='structured-patch'){
   const flag=args.indexOf('--json-schema');
   assert.ok(flag>0);assert.deepEqual(JSON.parse(readFileSync(args[flag+1],'utf8')).required,[mode==='structured'?'tsx':'replacements']);
   child.stdout.write(JSON.stringify({init:{model:args[args.indexOf('--model')+1]}})+'\n');
   child.stdout.write(JSON.stringify({result:{status:'SUCCESS',structured_output:mode==='structured'?{tsx:generatedScene}:{replacements}}})+'\n');
   child.stdout.end();child.stderr.end();child.emit('close',0);
  }else if(mode==='recover'&&count===2){
   child.stdout.write(JSON.stringify({init:{model:args[args.indexOf('--model')+1]}})+'\n');
   child.stdout.write(JSON.stringify({result:{status:'SUCCESS',response:'{"ok":true}'}})+'\n');
   child.stdout.end();child.stderr.end();child.emit('close',0);
  }else{
   if(mode==='budget-exhausted')exhaustBudget?.();
   child.stderr.write('AGY_ERROR {"reason":"print_timeout","status":"DEADLINE_EXCEEDED"}');
   child.stdout.end();child.stderr.end();child.emit('close',3);
  }
 },10);return child;
}}});
// The fallback case intentionally starts at xhigh. Load local configuration
// first, then isolate this simulated provider from the operator's model choice.
await import('../src/config/db');
process.env.AGY_MODEL='gemini-4-hydrogen-xhigh';delete process.env.AGY_FIXED_EFFORT;
const {ask,AgentTimeoutError,AgentQuotaError}=await import('../src/services/agents/cli');
const {z}=await import('zod');
assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Return JSON',{}),{ok:true});assert.equal(calls,2);
assert.match(models[0],/-xhigh$/);assert.match(models[1],/-high$/,'timeout fallback must not repeat the same expensive effort');
calls=0;mode='always-timeout';
await assert.rejects(ask(z.object({ok:z.boolean()}),'Return JSON',{}),AgentTimeoutError);
assert.equal(calls,2,'timeout retry is bounded; partial output never accepted');
calls=0;mode='always-timeout';
await assert.rejects(ask(z.object({ok:z.boolean()}),'Return JSON',{},undefined,[],{effort:'high'}),AgentTimeoutError);
assert.equal(calls,1,'an already high-effort timeout must preserve its checkpoint without an identical retry');
calls=0;
await assert.rejects(ask(z.object({ok:z.boolean()}),'Return JSON',{},undefined,[],{effort:'medium'}),AgentTimeoutError);
assert.equal(calls,1,'a mechanical role timeout must not silently increase effort and quota');
calls=0;mode='quota';const before=Date.now();
await assert.rejects(ask(z.object({ok:z.boolean()}),'Return JSON',{}),(error:any)=>error instanceof AgentQuotaError&&error.retryAt>=before+3723000&&error.retryAt<before+3730000);
assert.equal(calls,1,'quota exhaustion must not create paid retry sessions');
calls=0;mode='quota-clean-exit';
await assert.rejects(ask(z.object({ok:z.boolean()}),'Return JSON',{}),AgentQuotaError);assert.equal(calls,1);
calls=0;mode='structured';
assert.deepEqual(await ask(z.object({tsx:z.string().min(20)}),'Return TSX',{}),{tsx:generatedScene});
assert.equal(calls,1);
calls=0;mode='structured-patch';
const {scenePatchSchema}=await import('../src/services/sceneCode');
assert.deepEqual(await ask(scenePatchSchema,'Return scene patch',{}),{replacements});
assert.equal(calls,1);
console.log('PASS CLI native structured scene response and scene patches, bounded timeout retry; child process is simulated.');
for(const [name,expected,n] of [['terminated',/signal SIGTERM/,1],['opaque-exit',/exit 4294967295/,1],['unavailable',/UNAVAILABLE.*fixture service outage/,2]] as const){
 calls=0;mode=name;await assert.rejects(ask(z.object({ok:z.boolean()}),'Fixture',{}),expected);assert.equal(calls,n);
}
console.log('PASS signal and unknown exit survive without speculative retries; structured transient failure retries once.');
const realNow=Date.now;let now=realNow();
try{
 Date.now=()=>now;exhaustBudget=()=>{now+=1801000;};calls=0;mode='budget-exhausted';
 await assert.rejects(ask(z.object({ok:z.boolean()}),'Fixture',{}),AgentTimeoutError);
 assert.equal(calls,1,'all retries share one deadline; exhausting it never launches another paid process');
}finally{Date.now=realNow;}
