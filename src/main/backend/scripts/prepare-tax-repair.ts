import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {db,storage} from '../src/config/db';
import {voice} from '../src/services/voice';
import {fileIdentity,fingerprint,mediaFile} from '../src/services/artifacts';
const root=path.join(storage,'l4-voiced-pilot/offline-repair');
const spec=JSON.parse(await readFile(path.join(root,'repair-spec.json'),'utf8'));
const held=JSON.parse(await readFile(path.join(storage,'l4-voiced-pilot/live-resume/observed-terminal.json'),'utf8')).detail;
try{
 const prepared=[];
 for(const scene of spec.scenes){
  if(scene.reuseVoice){prepared.push(scene);continue;}
  const spoken=scene.utterances.join(' '),segment=await voice(spoken,held.brand);
  assert.ok(segment.cues.every(c=>c.provenance==='verified-anchor'&&c.granularity==='utterance'),'Do not promote old estimated audio');
  assert.equal(segment.cues.length,scene.utterances.length);
  prepared.push({...scene,spoken,segment,file:await mediaFile(segment.media),sha256:await fileIdentity(await mediaFile(segment.media))});
  await writeFile(path.join(root,'prepared-voices.json'),JSON.stringify({draftId:held.id,baseTimelineHash:fingerprint(held.state.timeline),baseEncodedHash:held.state.currentcut.encodedHash,prepared,unapplied:true},null,2));
  console.log('Prepared',scene.sceneId,'real WAV frames',segment.frames,'utterance anchors',segment.cues.length);
 }
}finally{await db.end();}
