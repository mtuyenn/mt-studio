import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import * as childProcess from 'node:child_process';
import {existsSync} from 'node:fs';
import {z} from 'zod';
await import('../src/config/db');
process.env.STUDIO_SCENE_PROVIDER='codex';process.env.CODEX_SCENE_MODEL='gpt-6-luna';process.env.CODEX_SCENE_EFFORT='xhigh';process.env.CODEX_PATH='codex-fixture.exe';process.env.CODEX_TIMEOUT_SECONDS='30';
let controller=new AbortController(),mode='valid',calls=0;const runs:any[]=[],attempts:any[]=[],packets:any[]=[];
const nativeSetTimeout=globalThis.setTimeout;
mock.module('../src/services/activity.ts',{exports:{jobSignal:()=>controller.signal,recordModelAttempt:async(a:any)=>{attempts.push(a);},agentSignal:async()=>{},clearAgentSignal:async()=>{},activity:async(_label:string,_progress:number,work:()=>unknown)=>work()}});
mock.module('node:child_process',{exports:{...childProcess,spawn:(exe:string,args:string[],options:any)=>{
 const child:any=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();calls++;runs.push({exe,args,cwd:options.cwd});
 child.kill=()=>{child.stdout.end();child.stderr.end();child.emit('close',null,'SIGTERM');};
 const emit=(event:any)=>child.stdout.write(JSON.stringify(event)+'\n');
 function finish(){child.stdout.end();child.stderr.end();child.emit('close',0,null);}
 if(!args.includes('exec')){nativeSetTimeout(()=>{emit({init:{model:args[args.indexOf('--model')+1]}});emit({result:{status:'SUCCESS',response:'{"ok":true}'}});finish();},1);return child;}
 let stdin='';child.stdin.on('data',(b:any)=>{stdin+=b;});child.stdin.on('finish',()=>nativeSetTimeout(()=>{
  assert.ok(stdin.includes('Input JSON:'));assert.ok(stdin.includes('JSON schema:'));assert.ok(!args.some(a=>a.includes('Input JSON:')),'large packets use stdin, not Windows command-line arguments');
  const packet=JSON.parse(stdin.slice(stdin.lastIndexOf('Input JSON: ')+12));packets.push(packet);
  if(mode==='cancel'){nativeSetTimeout(()=>controller.abort(Error('fixture cancellation')),5);return;}
  if(mode==='timeout')return;
  if(mode==='quota'){emit({type:'turn.failed',error:{message:'You have hit your usage limit'}});finish();return;}
  emit({type:'item.completed',item:{type:'agent_message',text:mode==='invalid'?'{"wrong":true}':stdin.includes('paint-fixture')?JSON.stringify({tsx:'export default function Scene(){return <div>Fixture</div>}'}):'{"ok":true}'}});
  emit({type:'turn.completed',usage:{input_tokens:101,output_tokens:20,cached_input_tokens:40}});finish();
 },1));return child;
}}});
const {ask,AgentTimeoutError,AgentQuotaError}=await import('../src/services/agents/cli');
const context={files:[{name:'context-aaaaaaaaaaaaaaaaaaaaaaaa.txt',content:'target code\n'.repeat(5000)},{name:'context-bbbbbbbbbbbbbbbbbbbbbbbb.txt',content:'untouched code'}],required:()=>['context-aaaaaaaaaaaaaaaaaaaaaaaa.txt']};
const options={role:'scene' as const,context,effort:'medium' as const};
assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Fixture',{}),{ok:true});assert.ok(!runs.at(-1).args.includes('exec'),'writer/reviewer stays on AGY');
assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],options),{ok:true});
const run=runs.at(-1);assert.equal(run.exe,'codex-fixture.exe');assert.equal(run.args[run.args.indexOf('--model')+1],'gpt-6-luna');assert.ok(run.args.includes('model_reasoning_effort=xhigh'),'caller medium effort cannot downgrade the selected Codex xhigh');assert.equal(run.args[run.args.indexOf('--sandbox')+1],'read-only');assert.ok(run.args.includes('--ephemeral'));assert.ok(run.args.includes('--ignore-user-config'));assert.ok(!existsSync(run.cwd),'owned workspace is removed');
assert.deepEqual(packets.at(-1).sceneCodeContext,context.files,'all scoped UTF-8 source bytes arrive through stdin without shell reads/truncation');assert.ok(run.args.includes('shell_tool'));assert.ok(run.args.includes('multi_agent'));
const scoped={files:context.files.slice(0,1),required:context.required};assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],{...options,context:scoped}),{ok:true});assert.equal(packets.at(-1).sceneCodeContext.length,1,'explicit scoped edits send no unrelated scene code');
assert.equal(attempts.at(-1).usage.total_tokens,121);assert.equal(attempts.at(-1).outcome,'success');
await assert.rejects(ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],{...options,context:{...context,required:()=>['missing-code']}}),/chưa đọc đủ/,'a result cannot edit absent scene context');
for(const name of ['invalid','quota']){
 mode=name;const before=calls;await assert.rejects(ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],options),name==='quota'?AgentQuotaError:undefined);assert.equal(calls,before+1,'no retries or silent Gemini fallback');assert.ok(!existsSync(runs.at(-1).cwd));
}
mode='cancel';await assert.rejects(ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],options),/fixture cancellation/);assert.equal(attempts.at(-1).outcome,'aborted');controller=new AbortController();
mode='timeout';globalThis.setTimeout=((fn:any,ms:any,...args:any[])=>nativeSetTimeout(fn,ms>29000&&ms<=30000?10:ms,...args)) as typeof setTimeout;
try{await assert.rejects(ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],options),AgentTimeoutError);assert.equal(attempts.at(-1).outcome,'timeout');}finally{globalThis.setTimeout=nativeSetTimeout;}
mode='valid';const {paintScene}=await import('../src/services/agents/StoryboardAgent');
const before=calls;const painted=await paintScene({}, {line:'paint-fixture'},0,[]);assert.ok(painted.tsx.includes('function Scene'));assert.equal(calls,before+1);assert.ok(runs.at(-1).args.includes('exec'),'actual scene artist routes to Codex');
const {stepKey}=await import('../src/services/pipelineInputs');
const draft:any={state:{},sources:[],brand:{},skill:null,format:'video',channel:'TikTok',plan:{scenes:[]}};
const art=await stepKey(draft,'art'),qa=await stepKey(draft,'qa');process.env.CODEX_SCENE_MODEL='gpt-6-sol';
assert.notEqual(await stepKey(draft,'art'),art,'a changed artist invalidates generation checkpoints');assert.equal(await stepKey(draft,'qa'),qa,'the writer/source review is not invalidated by the artist choice alone');process.env.CODEX_SCENE_MODEL='gpt-6-luna';
console.log('PASS native Codex scene routing and Gemini writer separation, fixed Luna/xhigh, complete UTF-8 context via stdin, explicit scope, missing context rejection, usage, quota, cancellation, timeout, invalid schema, no fallback/retry, and workspace cleanup. CLI child is simulated.');
