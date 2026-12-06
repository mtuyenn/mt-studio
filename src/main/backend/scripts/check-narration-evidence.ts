import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {narrationTiming} from '../src/services/narrationTiming';
import {resolveCue,type NarrationCue} from '../../../shared/narration';
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const texts=['Cơ quan thuế hướng dẫn doanh nghiệp.','Không phải nộp hồ sơ.','Đến hết ngày 30/6/2028.'];
const spoken=texts.join(' '),rate=8000,pcm=Buffer.alloc(rate*2*3);
for(let i=0;i<pcm.length/2;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.1)*1000),i*2);
const header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(36+pcm.length,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*2,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);
const wav=Buffer.concat([header,pcm]),frames=90;
const e={version:'vieneu-utterances-v1',spoken,sampleRate:rate,samples:rate*3,pcmHash:hash(pcm),utterances:texts.map((text,i)=>({text,startSample:i*rate,endSample:(i+1)*rate,pcmHash:hash(pcm.subarray(i*rate*2,(i+1)*rate*2))}))};
const fixture={audioHash:hash(wav)};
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
console.log('PASS actual PCM evidence, unavailable/transcript-only/changed/stale evidence -> estimates; exact native boundaries retained');
