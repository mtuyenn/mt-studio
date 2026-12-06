import {readFile} from 'node:fs/promises';
import {getQuickJS} from 'quickjs-emscripten';
import {z} from 'zod';
import {ask} from './agents/cli';
import type {Detail} from '../../../../shared/types';
import {fingerprint} from './artifacts';

export const traceReader = 'algorithm-trace-v1';
const programSchema = z.object({title:z.string().min(1).max(180),inputJson:z.string().max(4000),code:z.string().min(1).max(12000)});
export type AlgorithmProgram = z.infer<typeof programSchema>;
export type AlgorithmRun = {title:string;code:string;input:unknown;steps:{state:unknown;commands:unknown[]}[];result:unknown};
const toolsUrl = new URL('../../resources/skills/customer-profiles/algorithm-trace/tracers.js',import.meta.url);

export function traceInputKey(d:Pick<Detail,'sources'|'topic'|'channelProfile'>){
 return fingerprint([traceReader,d.topic,d.channelProfile?.instructions,d.sources.filter(s=>s.analysis?.reader!==traceReader).map(s=>[s.id,s.label,s.extracted])]);
}

export async function runAlgorithm(program:AlgorithmProgram):Promise<AlgorithmRun> {
 const {title,inputJson,code}=programSchema.parse(program);
 const input=JSON.parse(inputJson);
 const [engine,tracers]=await Promise.all([getQuickJS(),readFile(toolsUrl,'utf8')]);
 const vm=engine.newContext();
 try {
  vm.runtime.setMemoryLimit(12*1024*1024);
  vm.runtime.setMaxStackSize(256*1024);
  const deadline=Date.now()+750;
  vm.runtime.setInterruptHandler(()=>Date.now()>deadline);
  const script=`(()=>{
   "use strict";
   ${tracers}
   const steps=[];
   let size=0;
   function emit(state) {
    if(state===undefined)throw Error('Missing algorithm state');
    const snapshot=JSON.stringify({state,commands});
    size+=snapshot.length;
    if(steps.length>=128 || size>28000)throw Error('Example exceeds the trace budget; use a smaller input');
    steps.push(JSON.parse(snapshot));
    commands=[];
   }
   const solve=(input,emit)=>{${code}\n};
   const result=solve(JSON.parse(${JSON.stringify(JSON.stringify(input))}),emit);
   if(!steps.length || result===undefined || commands.length)throw Error('Emit each completed step and return a JSON result');
   return JSON.stringify({steps,result});
  })()`;
  const execution=vm.evalCode(script,'worked-example.js',{type:'global'});
  if(execution.error){
   try {throw Error('Chạy ví dụ thất bại: '+String(vm.dump(execution.error)?.message||'JavaScript error').slice(0,300));}
   finally {execution.error.dispose();}
  }
  try {
   if(vm.typeof(execution.value)!=='string')throw Error('Invalid trace result');
   const serialized=vm.getString(execution.value);
   if(serialized.length>36000)throw Error('Kết quả ví dụ quá dài');
   const receipt=z.object({steps:z.array(z.object({state:z.json(),commands:z.array(z.json())})).min(1).max(128),result:z.json()}).parse(JSON.parse(serialized));
   return {title,code,input,...receipt};
  } finally {execution.value.dispose();}
 } finally {vm.dispose();}
}

export function traceText(run:AlgorithmRun) {
 return [run.title,'Input: '+JSON.stringify(run.input),...run.steps.map((step,i)=>'Step '+(i+1)+': '+JSON.stringify(step)),
  'Result: '+JSON.stringify(run.result),'JavaScript (executed in QuickJS):',run.code].join('\n');
}

export async function prepareAlgorithmRun(d:Pick<Detail,'skill'|'sources'|'topic'|'channelProfile'>) {
 if(d.skill?.settings.algorithmTrace!==true)return;
 const sources=d.sources.filter(s=>s.analysis?.reader!==traceReader);
 const request=sources.filter(s=>s.kind==='text').map(s=>s.extracted||'').join('\n');
 // An explicit trace-js block contains a JSON program, including its exact input.
 const block=/^```trace-js\s*\r?\n([\s\S]*?)^```\s*$/m.exec(request);
 if(block)return runAlgorithm(programSchema.parse(JSON.parse(block[1])));
 const tracerContract='Instantiate with new, e.g. const cells=new Array1DTracer("values"); cells.set(input.values); cells.select(mid); emit({mid}); cells.deselect(mid);. set and select return undefined, so never chain calls. Array1DTracer supports set(array), select(index), deselect(index), patch(index,value), depatch(index). GraphTracer supports visit(node,parent,cost). emit accepts a single serializable state object. Never call tracer.emit, tracer.delay or emit.step.';
 const {program}=await ask(z.object({program:programSchema.nullable()}),
  'Decide whether this video explains an algorithm or a small coding problem with a worked example. Return program=null for other science and mechanism videos. For an algorithm write a synchronous JavaScript function BODY taking input and emit. Respect supplied input and algorithm, or choose one small example if unspecified. inputJson must be valid JSON. Actually implement and run the computation: call emit({line, ...meaningful current variables}) inside its decision points, and return its result. Never provide a list of precomputed expected steps. Available tracers are Array1DTracer, Array2DTracer and GraphTracer; their set, select, patch or visit commands as appropriate are captured at the next emit. No imports, external APIs, timers or I/O. The trace describes only this JavaScript example. Keep it small enough for a short video.',
  {runtimeContract:tracerContract,topic:d.topic,channelInstructions:d.channelProfile?.instructions,sources:sources.map(s=>({label:s.label,text:s.extracted}))},undefined,[],{effort:'medium'});
 if(!program)return;
 try {return await runAlgorithm(program);}
 catch(error){
  const repair=await ask(z.object({code:programSchema.shape.code}),
   'Correct the runtime failure in this JavaScript function body. Keep the same algorithm, exact input, return contract and real decision points. Use the supplied tracer API, or emit plain JSON states directly. Never hardcode the answer. Return only the corrected body.',
   {runtimeContract:tracerContract,program,error:(error as Error).message},undefined,[],{effort:'medium'});
  return runAlgorithm({...program,code:repair.code});
 }
}
