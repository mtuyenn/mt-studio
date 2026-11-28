import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../src/config/db';
import {db} from '../src/config/db';
const id=(await readFile('../../../target/remotion-smoke-id.txt','utf8')).trim();const api='http://127.0.0.1:4000/api';
const before=await (await fetch(api+'/drafts/'+id)).json();assert.equal(before.status,'done');assert.ok(before.state.run);
try{
 for(const stage of ['evidence','creative','qa','art','media','visual','render']){
  const response=await fetch(api+'/internal/jobs/'+id+'/steps/'+stage,{method:'POST',headers:{'X-Studio-Token':process.env.N8N_STUDIO_TOKEN!,'X-Studio-Run':before.state.run}});assert.equal(response.status,200);assert.equal((await response.json()).cached,true);
 }
 const stale=await fetch(api+'/internal/jobs/'+id+'/steps/evidence',{method:'POST',headers:{'X-Studio-Token':process.env.N8N_STUDIO_TOKEN!,'X-Studio-Run':crypto.randomUUID()}});assert.equal(stale.status,409);
 const after=await (await fetch(api+'/drafts/'+id)).json();assert.equal(after.status,'done');assert.equal(after.output.id,before.output.id);assert.deepEqual(after.events,before.events);
 console.log('PASS completed stages replay without model work; stale execution cannot change current output or job status');
}finally{await db.end();}
