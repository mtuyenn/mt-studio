import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {narrationTiming} from '../src/services/narrationTiming';
import {resolveCue,type NarrationCue} from '../../../shared/narration';
const root=path.resolve('../../../storage/l4-voiced-pilot/timing');
const fixture=JSON.parse(await readFile(path.join(root,'normal-result.json'),'utf8'));
const {spoken,frames,timingEvidence:e}=fixture.result;
const wav=await readFile(fixture.file);
const valid=narrationTiming(spoken,wav,frames,[],e);
assert.ok(valid.cues.every(c=>c.provenance==='verified-anchor'&&c.granularity==='utterance'));
assert.equal(valid.audioHash,fixture.audioHash);
const variants:{name:string;bytes:Buffer;evidence:unknown}[]=[{name:'unavailable',bytes:wav,evidence:undefined},
 {name:'transcript-only',bytes:wav,evidence:{text:spoken,start:0,end:frames/30}}];
const changed=Buffer.from(wav);changed[changed.length-5]^=1;
variants.push({name:'changed-WAV',bytes:changed,evidence:e});
for(const name of ['changed-text','shifted-range','changed-segment-hash','missing-segment','changed-total','truncated-WAV']){
 const bad=structuredClone(e);let bytes=wav;
 if(name==='changed-text')bad.utterances[1].text='An unrelated utterance';
 if(name==='shifted-range')bad.utterances[1].startSample++;
 if(name==='changed-segment-hash')bad.utterances[1].pcmHash='0'.repeat(64);
 if(name==='missing-segment')bad.utterances.splice(1,1);
 if(name==='changed-total')bad.samples++;
 if(name==='truncated-WAV')bytes=wav.subarray(0,50);
 variants.push({name,bytes,evidence:bad});
}
const rejected=variants.map(v=>{const r=narrationTiming(spoken,v.bytes,frames,[],v.evidence);assert.ok(r.cues.every(c=>c.provenance==='estimate'&&!c.anchor),v.name+' must not invent trusted timing');return {name:v.name,note:r.timingNote};});
// Native protocol fixtures concern preservation, not a claim of new Edge synthesis.
const native:NarrationCue[]=[{word:'Không',at:13,end:20,provenance:'native',granularity:'word',evidence:'provider fixture'},
 {word:'phải',at:22,end:27,provenance:'native',granularity:'word',evidence:'provider fixture'}];
const preserved=narrationTiming('Không phải',wav,frames,native,e);
assert.deepEqual(preserved.cues.map(c=>[c.word,c.at,c.end,c.provenance,c.granularity]),native.map(c=>[c.word,c.at,c.end,c.provenance,c.granularity]));
assert.ok(preserved.cues.every(c=>c.audioHash===fixture.audioHash));
assert.equal(resolveCue(preserved.cues,'Không phải')?.at,13);
assert.equal(resolveCue([{...native[0],audioHash:'a'},{...native[1],audioHash:'b'}],'Không phải')?.provenance,'estimate');
const date=resolveCue(valid.cues,'Đến hết ngày 30/6/2028');
assert.equal(date?.provenance,'verified-anchor');assert.equal(date?.audioHash,fixture.audioHash);assert.ok(date?.anchor);
assert.equal(resolveCue(valid.cues,'30/6/2028')?.provenance,'estimate');assert.equal(resolveCue(valid.cues,'30/6/2028')?.anchor,undefined);
await writeFile(path.join(root,'evidence-check.json'),JSON.stringify({audioHash:fixture.audioHash,date,rejected,nativePreserved:preserved.cues,nativeIsFixture:true},null,2));
console.log('PASS actual PCM evidence, unavailable/transcript-only/changed/stale evidence -> estimates; exact native boundaries retained');
