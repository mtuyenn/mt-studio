import assert from 'node:assert/strict';
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {mock} from 'node:test';
import {createHash} from 'node:crypto';
import {resolveCue} from '../../../shared/narration';
import type {Brand} from '../../../shared/types';
// The normal voice seam, real local runtime/FFmpeg, isolated artifact storage.
// No service, worker, database connection, or draft is created.
const root=path.resolve('../../../storage/l4-voiced-pilot/timing/normal-utterances');
await mkdir(path.join(root,'voice'),{recursive:true});
mock.module('../src/config/db.ts',{exports:{storage:root,db:{}}});
const {voice}=await import('../src/services/voice');
const brand:Brand={name:'L4 scoped timing',voice:'vieneu-hai-dang',color:'#112233',tone:'',template:'auto',contact:'',preferred:'',avoid:'',logo:'',dictionary:{}};
const spoken='Cơ quan thuế hướng dẫn doanh nghiệp. Không phải nộp hồ sơ. Đến hết ngày 30/6/2028.';
const result=await voice(spoken,brand);
const phrase='Không phải nộp hồ sơ';
assert.equal(resolveCue(result.cues,phrase)?.provenance,'verified-anchor','normal local narration must expose a byte-verified utterance anchor');
assert.equal(resolveCue(result.cues,phrase)?.granularity,'utterance');
assert.equal(resolveCue(result.cues,'Đến hết ngày 30/6/2028')?.provenance,'verified-anchor');
assert.equal(resolveCue(result.cues,'30/6/2028')?.provenance,'estimate','an internal date has no measured word boundary');
for(const cue of result.cues){
 assert.ok(cue.anchor);
 assert.ok(Math.abs(cue.at/30-cue.anchor.startSample/cue.anchor.sampleRate)<=1/60+1e-9,'cue frame must stay within half a frame of its actual PCM container');
}
const file=path.join(root,'voice',path.basename(result.media));
const audioHash=createHash('sha256').update(await readFile(file)).digest('hex');
const cached=await voice(spoken,brand);assert.deepEqual(cached,result,'valid receipt reuses audio and anchors');
await writeFile(path.resolve('../../../storage/l4-voiced-pilot/timing/normal-result.json'),JSON.stringify({file,audioHash,result},null,2));
const metadata=file+'.json',original=await readFile(metadata,'utf8');
try{
 const missing=JSON.parse(original);delete missing.timingEvidence;
 await writeFile(metadata,JSON.stringify(missing));
 assert.ok((await voice(spoken,brand)).cues.every(c=>c.provenance==='estimate'),'a cached anchor without its construction receipt cannot stay trusted');
}finally{await writeFile(metadata,original);}
// A held pre-anchor WAV must remain reusable without resynthesis or rewriting.
const heldRoot=path.resolve('../../../storage/l4-voiced-pilot');
const heldAudio=JSON.parse(await readFile(path.join(heldRoot,'audio-evidence.json'),'utf8')).voices[0];
const heldFile=path.resolve('../../../storage',heldAudio.media.replace('/media/',''));
const heldMetadata=JSON.parse(await readFile(heldFile+'.json','utf8'));
const legacyId=createHash('sha256').update(JSON.stringify([heldMetadata.spoken,brand.voice,process.env.VOICE_PROVIDER||'auto'])).digest('hex').slice(0,32);
const legacy=path.join(root,'voice',legacyId+'.wav');
await copyFile(heldFile,legacy);await writeFile(legacy+'.json',JSON.stringify({...heldMetadata,media:'/media/voice/'+legacyId+'.wav'}));
const python=process.env.LOCAL_VOICE_PYTHON;process.env.LOCAL_VOICE_PYTHON='not-an-installed-python';
try{
 const reused=await voice(heldMetadata.spoken,brand);
 assert.equal(reused.media,'/media/voice/'+legacyId+'.wav');assert.ok(reused.cues.every(c=>c.provenance==='estimate'));
 assert.equal(createHash('sha256').update(await readFile(legacy)).digest('hex'),heldAudio.sha256);
}finally{if(python===undefined)delete process.env.LOCAL_VOICE_PYTHON;else process.env.LOCAL_VOICE_PYTHON=python;}
console.log('PASS normal narration: real VieNeu WAV, full-utterance/date anchors, uncertain internal date, byte-bound cache');
