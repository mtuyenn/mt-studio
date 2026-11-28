import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {db,storage,transaction} from '../src/config/db';
import {detail} from '../src/models/studio';
import {fileIdentity,fingerprint} from '../src/services/artifacts';
const root=path.join(storage,'l4-voiced-pilot'),saved=JSON.parse(await readFile(path.join(root,'held-checkpoint.json'),'utf8')).detail;
const id=crypto.randomUUID(),run=crypto.randomUUID(),mapping:Record<number,number>={},calls:string[]=[];let compatible=true;
mock.module('../src/services/agents/cli.ts',{exports:{model:'external-model-fixture',ask:async(schema:any,_instruction:string,data:any)=>{
 if(data.transcript){calls.push('review');const line=data.transcript.find((s:any)=>s.scene==='scene-4').text;return schema.parse({craftReview:{issues:[],observations:['Fixture art review'],uncertainty:[]},conditionCoverage:data.conditionGroups.map((g:any)=>({source:g.source,scope:g.scope,applies:true,scopeClaim:line,items:g.conditions.map((_c:any,i:number)=>({index:i+1,representedBy:i<2?[line]:[]}))})),coverage:['Fixture classification of real retained encoded frames'],uncertainty:[],issues:[]});}
 if(data.proposal){calls.push('compatibility');return schema.parse({compatible,reason:'Fixture revalidation of retained proposal, without changing it'});}
 if(data.candidateUnits){calls.push('fidelity');throw Error('fixture transport stop after recovery');}
 throw Error('Earlier n8n stage or creative authoring must not run during retained-cut recovery');
}}});
const {runStep}=await import('../src/jobs/queue');const {voicedReview,recoverLegacyRound,requirePassingCut}=await import('../src/services/roughCut');
const remap=(value:any):any=>Array.isArray(value)?value.map(remap):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,k==='source'&&typeof v==='number'?(mapping[v]??v):remap(v)])):value;
try{
 await transaction(async cx=>{await cx.query("INSERT INTO drafts(id,format,channel,template,topic,voice) VALUES (?,?,?,?,?,?)",[id,saved.format,saved.channel,saved.template,saved.topic+' [SCOPED RECOVERY]',saved.brand.voice]);
  for(const source of saved.sources){const [r]=await cx.query<any>('INSERT INTO sources(draft_id,kind,label,media,extracted,error,analysis) VALUES (?,?,?,?,?,?,?)',[id,source.kind,source.label,source.media,source.extracted,source.error,JSON.stringify(source.analysis)]);mapping[source.id]=r.insertId;}
  const state=remap(saved.state);state.run=run;
  await cx.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,?)",[id,JSON.stringify(remap(saved.plan)),JSON.stringify(state),JSON.stringify(saved.events)]);
 });
 const before=await detail(id),round=before.state.repairs.rounds[0],cutHash=await fileIdentity(before.state.currentcut.file);assert.equal(round.status,'directed');assert.equal(round.mode,undefined);assert.equal(round.binding,undefined);assert.equal(round.proposalKey,undefined);
 const {heartbeat:priorHeartbeat,...beforeState}=before.state;
 for(const stage of ['evidence','creative','qa','art','media']){const response=await runStep(id,stage,run);assert.equal(response.cached,true);const after=await detail(id);const {heartbeat,...state}=after.state;assert.ok(heartbeat);assert.equal(fingerprint(state),fingerprint(beforeState),'recovery skip changes only the ownership heartbeat');assert.equal(fingerprint(after.plan),fingerprint(before.plan));assert.equal(fingerprint(after.events),fingerprint(before.events));}
 assert.equal(calls.length,0,'upstream retry stages must not invoke models or replace retained work');
 await assert.rejects(voicedReview(id),/fixture transport stop after recovery/);const first=await detail(id),recovered=first.state.repairs.rounds[0];
 assert.equal(first.state.repairs.rounds.length,1);assert.deepEqual(first.state.currentcut,before.state.currentcut);assert.deepEqual(first.state.timeline,before.state.timeline);assert.deepEqual(first.plan,before.plan);assert.deepEqual(recovered.plan,round.plan);assert.deepEqual(recovered.recovery.originalRound,round);assert.ok(recovered.mode&&recovered.binding&&recovered.proposalKey);assert.equal(recovered.recovery.phase,'validated');
 const retained=recovered.recovery.review;await assert.rejects(requirePassingCut({...first,state:{...first.state,currentcut:{...first.state.currentcut,key:retained.key,file:retained.file,encodedHash:retained.encodedHash},cutreview:{...retained,pass:true,issues:[]}}}),/passing.*receipt/i);
 const count=calls.length;for(const stage of ['evidence','creative','qa','art','media'])assert.equal((await runStep(id,stage,run)).cached,true);
 await assert.rejects(voicedReview(id),/fixture transport stop after recovery/);const second=await detail(id);assert.equal(second.state.repairs.rounds.length,1);assert.equal(second.state.repairs.rounds[0].number,1);assert.deepEqual(second.state.repairs.rounds[0].plan,round.plan);assert.deepEqual(calls.slice(count),['fidelity']);assert.equal(await fileIdentity(second.state.currentcut.file),cutHash);
 const rejectedState=structuredClone(before.state);rejectedState.repairs.rounds[0].recovery={phase:'review',originalRound:structuredClone(round),originalCut:structuredClone(before.state.currentcut),review:second.state.repairs.rounds[0].recovery.review};
 await db.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify(rejectedState),id]);compatible=false;const incompatible=await detail(id),priorCalls=calls.length;assert.equal(await recoverLegacyRound(incompatible,incompatible.state.repairs.rounds[0]),false);const rejected=await detail(id);assert.equal(rejected.state.repairs.rounds[0].status,'rejected');assert.equal(rejected.state.repairs.rounds.length,1);assert.deepEqual(rejected.state.currentcut,before.state.currentcut);assert.deepEqual(rejected.state.timeline,before.state.timeline);assert.deepEqual(rejected.state.repairs.rounds[0].plan,round.plan);assert.deepEqual(calls.slice(priorCalls),['compatibility']);
 await mkdir(path.join(root,'rework'),{recursive:true});await writeFile(path.join(root,'rework/legacy-recovery.json'),JSON.stringify({source:'held-checkpoint.json',sourceIdentityMapping:mapping,calls,originalCut:before.state.currentcut,originalRound:round,recoveredRound:second.state.repairs.rounds[0],rejectedRound:rejected.state.repairs.rounds[0],checks:['earlier n8n stages are read-only recovery skips','original cut/timeline/base plan/proposal/history preserved','fresh retained-MP4 review and independent proposal validation precede any execution','second retry reuses refreshed evidence in reserved round 1','transport failure does not reset or double-charge budget'],fixture:'External review/compatibility decisions are fixtures; source identity mapping isolates database rows; encoded media, extraction, hashes, checkpoints and owner paths are real'},null,2));
 console.log('PASS saved legacy directed pilot recovers within round 1; earlier n8n stages do not overwrite cut or double-charge budget');
}finally{await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
