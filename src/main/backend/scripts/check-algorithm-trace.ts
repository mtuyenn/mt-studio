import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mock} from 'node:test';
import type {Detail} from '../../../shared/types';

const binary={title:'Locate a value',inputJson:'{"values":[2,4,8,16],"target":4}',code:`
const cells=new Array1DTracer("values");
cells.set(input.values);
let lo=0, hi=input.values.length-1;
while(lo<=hi){
 const mid=Math.floor((lo+hi)/2);
 cells.select(mid); emit({lo,hi,mid});
 if(input.values[mid]===input.target)return mid;
 cells.deselect(mid); if(input.values[mid]<input.target)lo=mid+1;else hi=mid-1;
}
emit({lo,hi});return -1;`};
let requests=0;
mock.module('../src/services/agents/cli.ts',{exports:{ask:async()=>{requests++;return {program:binary};}}});
const {prepareAlgorithmRun,runAlgorithm}=await import('../src/services/algorithmTrace');
const brief={skill:{settings:{algorithmTrace:false}},topic:'Binary search',sources:[]} as unknown as Detail;
assert.equal(await prepareAlgorithmRun(brief),undefined);
assert.equal(requests,0);
brief.skill!.settings.algorithmTrace=true;
const automatic=await prepareAlgorithmRun(brief);
assert.equal(requests,1);
assert.equal(automatic?.result,1);
assert.deepEqual(automatic?.steps[0].commands.at(-1),[1,'select',[1]]);
const absent=await runAlgorithm({...binary,inputJson:'{"values":[2,4,8,16],"target":7}'});
assert.equal(absent.result,-1);
assert.ok(absent.steps.length>automatic!.steps.length);
const held=await runAlgorithm({title:'Snapshot',code:'const a=[1]; emit(a); a.push(2); emit(a); return a;',inputJson:'null'});
assert.deepEqual(held.steps.map(s=>s.state),[[1],[1,2]]);
await assert.rejects(runAlgorithm({...binary,code:'while(true){}'}),/interrupted/i);
const code=await readFile('resources/skills/customer-profiles/algorithm-trace/a-star.js','utf8');
const noRoute=await runAlgorithm({title:'Disconnected graph',code,inputJson:JSON.stringify({start:'S',goal:'G',heuristic:{S:0,G:0},edges:[]})});
assert.deepEqual(noRoute.result,{path:[],cost:null});
console.log('PASS scoped program planning, real QuickJS execution, tracer commands, changed input, immutable snapshots, timeout and unreachable goal.');
