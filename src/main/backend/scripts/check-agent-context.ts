import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {readdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {contextName,type AgentContextFiles} from '../src/services/agents/contextFiles';
let mode='complete',spawns=0,readBytes=0;
const names=['A','B','C'].map(contextName);
const context:AgentContextFiles={files:names.map((name,i)=>({name,content:('SCENE '+i+' code with Vietnamese chữ.\n').repeat(3000)})),required:(result:any)=>result.edits.length?[names[0]]:[]};
mock.module('node:child_process',{exports:{spawn:(_exe:string,args:string[],options:any)=>{
 spawns++;const child:any=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
 setTimeout(()=>{
  const all=readdirSync(options.cwd),required=all.filter(name=>/^(sources\.json|direction\.md|request\.md)/.test(name));
  const chosen=mode==='caption'?[]:all.filter(name=>name.startsWith(names[0])).sort();
  const files=[...required,...(mode==='missing'?chosen.slice(0,-1):chosen)];readBytes=0;
  const prompt=args.at(-1)!;assert.ok(!prompt.includes('SCENE 1 code'));assert.ok(!prompt.includes('SCENE 2 code'));
  child.stdout.write(JSON.stringify({init:{model:args[args.indexOf('--model')+1]}})+'\n');
  for(const name of files){if(name.startsWith('context-'))readBytes+=readFileSync(path.join(options.cwd,name)).length;child.stdout.write(JSON.stringify({step_update:{state:'DONE',tool_name:'read_file',tool_info:{parameters:{Path:name}}}})+'\n');}
  child.stdout.end(JSON.stringify({result:{status:'SUCCESS',response:JSON.stringify({edits:mode==='caption'?[]:[{scene:'A'}]})}})+'\n');child.stderr.end();child.emit('close',0);
 },0);return child;
}}});
const {ask}=await import('../src/services/agents/cli');
const schema=z.object({edits:z.array(z.object({scene:z.string()}))});
const data={scenes:names.map((name,i)=>({scene:String(i),codeContext:name}))};
await ask(schema,'Fixture lazy code',data,undefined,[],{context});
const offered=context.files.reduce((n,f)=>n+Buffer.byteLength(f.content),0);assert.ok(readBytes>0&&readBytes<offered/2,'only the changed scene is read');
mode='missing';await assert.rejects(ask(schema,'Fixture incomplete edited code',data,undefined,[],{context}),/chưa đọc đủ mã/);
mode='caption';await ask(schema,'Fixture caption only',data,undefined,[],{context});assert.equal(readBytes,0);
const before=spawns;await assert.rejects(ask(schema,'Fixture invalid context',data,undefined,[],{context:{...context,files:[{name:'../outside.txt',content:'forbidden'}]}}),/Invalid optional/);assert.equal(spawns,before);
console.log('PASS real CLI adapter accepts reading only edited-scene code, rejects an unread part before accepting its edit, permits caption-only edits without code reads, and blocks unsafe context paths before spawning. Child process is simulated.');
