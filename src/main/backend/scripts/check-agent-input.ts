import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {readdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
let omitPart=false,partialLast=false,partsSeen=0;
const data={sources:[{text:'Mức 150.000.000 đồng từ 31/12/2026 điều kiện "\\\\". '.repeat(9000)}],tail:'MỐC CUỐI'};
mock.module('node:child_process',{exports:{spawn:(_exe:string,args:string[],options:any)=>{
 const child:any=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
 setTimeout(()=>{
  const files=readdirSync(options.cwd).filter(name=>name.startsWith('sources.json')).sort();
  assert.ok(files.length>1);partsSeen=files.length;
  let joined='';
  for(const [idx,name] of files.entries()){
   const bytes=readFileSync(path.join(options.cwd,name));
   const text=bytes.toString();
   assert.ok(bytes.length<=24000);assert.ok(text.split('\n').length<=400);
   if(idx<files.length-1)assert.match(text,/[\n ]$/,'parts must split at newline or space rather than mid-number or mid-word');
   joined+=text;
  }
  assert.deepEqual(JSON.parse(joined),data,'every Unicode character and JSON escape survives partitioning');
  const model=args[args.indexOf('--model')+1];child.stdout.write(JSON.stringify({init:{model}})+'\n');
  for(const name of omitPart?files.slice(0,-1):files)
   child.stdout.write(JSON.stringify({step_update:{state:'DONE',tool_name:'read_file',tool_info:{parameters:{Path:name,...(partialLast&&name===files.at(-1)?{StartLine:1,EndLine:1}:{})}}}})+'\n');
  child.stdout.end(JSON.stringify({result:{status:'SUCCESS',response:'{"ok":true}'}})+'\n');
  child.stderr.end();child.emit('close',0);
 },0);
 return child;
}}});
const {ask}=await import('../src/services/agents/cli');
assert.deepEqual(await ask(z.object({ok:z.boolean()}),'Fixture complete-input check',data),{ok:true});
omitPart=true;
await assert.rejects(()=>ask(z.object({ok:z.boolean()}),'Fixture missing-input check',data),/chưa đọc đủ/);
omitPart=false;partialLast=true;
await assert.rejects(()=>ask(z.object({ok:z.boolean()}),'Fixture partial-input check',data),/chưa đọc đủ/);
console.log('PASS '+partsSeen+' bounded UTF-8 input parts reconstruct exact JSON; missing or partially read final part blocks acceptance. agy child is simulated.');
