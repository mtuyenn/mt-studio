import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import * as childProcess from 'node:child_process';
import {existsSync} from 'node:fs';
import {z} from 'zod';
await import('../src/config/db');
process.env.STUDIO_SCENE_PROVIDER='codex';process.env.CODEX_SCENE_MODEL='gpt-6-luna';process.env.CODEX_SCENE_EFFORT='xhigh';process.env.CODEX_PATH='codex-fixture.exe';process.env.CODEX_TIMEOUT_SECONDS='30';
process.env.STUDIO_DIRECTION_PROVIDER='codex';process.env.CODEX_DIRECTION_MODEL='gpt-6.1-sol';process.env.CODEX_DIRECTION_EFFORT='high';process.env.AGY_MODEL='gemini-4-neon-high';process.env.AGY_FIXED_EFFORT='1';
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
  if(mode==='credits'){child.stderr.write('Your workspace is out of credits. Ask your workspace owner to refill in order to continue.');child.stderr.end();child.stdout.end();child.emit('close',1,null);return;}
  if(mode==='quota'){emit({type:'turn.failed',error:{message:'You have hit your usage limit'}});finish();return;}
  const written={artDirection:'Dark number line',musicMood:'none',scenes:[{sceneId:'search',line:'Bạn sẽ tìm số bí mật thế nào?',source:99,visualBrief:'Narrow a sorted number line',screenText:['Tìm số'],backdrop:{color:'#101820',opacity:1,blur:0,panY:0}}]};
  const copy={angle:'Guess a number',title:'Binary search',captions:{Facebook:'Caption',TikTok:'Caption',Threads:'Caption'},cta:'',price:'',keywords:[]};
  const identity={domain:'algorithm',concept:'Search',material:'light',lighting:'soft',layout:'number line',environment:'dark',motif:'halving',palette:['#101820','#ffffff'],alternatives:[{concept:'cards',material:'paper',layout:'row',reason:'less clear'},{concept:'tree',material:'lines',layout:'branch',reason:'less direct'}],differenceFromRecent:'Different setting'};
  const text=mode==='invalid'?'{"wrong":true}':stdin.includes('paint-fixture')?JSON.stringify({tsx:'export default function Scene(){return <div>Fixture</div>}'}):stdin.includes('director-fixture')?JSON.stringify({...written,copy,visualIdentity:identity}):stdin.includes('story-fixture')?JSON.stringify(written):stdin.includes('copy-fixture')?JSON.stringify(copy):'{"ok":true}';
  emit({type:'item.completed',item:{type:'agent_message',text}});
  emit({type:'turn.completed',usage:{input_tokens:101,output_tokens:20,cached_input_tokens:40}});finish();
 },1));return child;
}}});
const {ask,AgentTimeoutError,AgentQuotaError}=await import('../src/services/agents/cli');
const context={files:[{name:'context-aaaaaaaaaaaaaaaaaaaaaaaa.txt',content:'target code\n'.repeat(5000)},{name:'context-bbbbbbbbbbbbbbbbbbbbbbbb.txt',content:'untouched code'}],required:()=>['context-aaaaaaaaaaaaaaaaaaaaaaaa.txt']};
const options={role:'scene' as const,context,effort:'medium' as const};
assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],{effort:'medium'}),{ok:true});assert.ok(!runs.at(-1).args.includes('exec'),'source/reviewer stays on AGY');assert.equal(runs.at(-1).args[runs.at(-1).args.indexOf('--model')+1],'gemini-4-neon-high');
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
process.env.STUDIO_SCENE_PROVIDER='agy';
assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],{role:'scene',effort:'xhigh'}),{ok:true});
assert.ok(!runs.at(-1).args.includes('exec'),'configured scene production uses Antigravity');assert.equal(runs.at(-1).args[runs.at(-1).args.indexOf('--model')+1],'gemini-4-neon-high','scene xhigh request cannot change fixed Gemini high');
const {StoryboardAgent,CreativeDirectorAgent}=await import('../src/services/agents/StoryboardAgent');
const {CopywriterAgent}=await import('../src/services/agents/CopywriterAgent');
assert.ok((await CopywriterAgent({topic:'copy-fixture'},[])).captions.TikTok);
assert.ok((await StoryboardAgent({topic:'story-fixture'}, {},[])).scenes.length);
const concept=await CreativeDirectorAgent({topic:'director-fixture',images:[]});assert.equal(concept.scenes[0].source,null,'writer does not invent selectable source IDs');
for(const run of runs.slice(-3)){assert.ok(run.args.includes('exec'));assert.equal(run.args[run.args.indexOf('--model')+1],'gpt-6.1-sol');assert.ok(run.args.includes('model_reasoning_effort=high'));assert.ok(!existsSync(run.cwd),'writer workspace is removed');}
const creative=await stepKey(draft,'creative'),sourceQa=await stepKey(draft,'qa'),sceneKey=await stepKey(draft,'art');
process.env.CODEX_DIRECTION_MODEL='gpt-6.2-sol';
assert.notEqual(await stepKey(draft,'creative'),creative,'writer choice invalidates script checkpoints');assert.equal(await stepKey(draft,'qa'),sourceQa,'writer config alone preserves source QA for unchanged content');assert.equal(await stepKey(draft,'art'),sceneKey,'writer config alone preserves artwork checkpoints for an unchanged plan');process.env.CODEX_DIRECTION_MODEL='gpt-6.1-sol';
for(const name of ['quota','credits','invalid']){mode=name;const count=calls;await assert.rejects(ask(z.object({ok:z.boolean()}),'Fixture',{},undefined,[],{role:'direction'}),name==='invalid'?undefined:AgentQuotaError);assert.equal(calls,count+1,'writer errors do not retry or fall back to Gemini');}
console.log('PASS Codex writer Sol/high; Gemini Neon/high for source, QA and scene production; actual copy/story/director routing, checkpoint isolation, native scene support, scoped UTF-8 context, timeout/cancellation/quota/schema and workspace cleanup. CLI children are simulated.');
