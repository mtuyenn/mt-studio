import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {resolveCue,type NarrationCue} from '../../../shared/narration';
const dir=path.resolve('../../../storage/l4-voiced-pilot');
const d=JSON.parse(await readFile(path.join(dir,'current.json'),'utf8')),audio=JSON.parse(await readFile(path.join(dir,'audio-evidence.json'),'utf8'));
const t=d.output?.timeline||d.state.timeline,findings=[];
for(const visual of t.tracks.visual){const voice=t.tracks.voice.find((v:any)=>v.scene===visual.scene);if(!voice)continue;
 const measured=audio.voices.find((v:any)=>v.media===voice.media);if(!measured)continue;
 const cues:NarrationCue[]=measured.recognized.flatMap((s:any)=>s.words.map((w:any)=>({word:w.word,at:Math.round(w.start*30),end:Math.round(w.end*30),provenance:'estimate',granularity:'token',audioHash:measured.sha256,evidence:'Offline faster-whisper small ASR candidate; approximate acoustic timestamps, no independently verified word boundaries; WAV '+measured.sha256})));
 const phrases=[...new Set<string>([...(visual.sounds||[]).flatMap((s:any)=>s.word?[s.word]:[]),...(voice.text||'').matchAll(/\d{1,2}\/\d{1,2}\/\d{4}/g)].map((v:any)=>typeof v==='string'?v:v[0]))];
 for(const phrase of phrases){const estimate=resolveCue(visual.cues||[],phrase),asr=resolveCue(cues,phrase);findings.push({scene:visual.scene,phrase,estimate,asr,estimateMinusASRms:estimate&&asr?Math.round((estimate.at-asr.at)*1000/30):null,uncertainty:asr?'ASR timestamps are approximate; recognition errors remain possible':'ASR phrase unresolved; no timing error claimed'});}
}
await writeFile(path.join(dir,'cue-error.json'),JSON.stringify({method:'Compare shared-resolver locations in original cue map against offline ASR word timestamps from the same hashed WAV',humanListening:false,findings},null,2));
console.log(JSON.stringify(findings.map(f=>({scene:f.scene,phrase:f.phrase,estimateMinusASRms:f.estimateMinusASRms,provenance:f.estimate?.provenance})),null,2));
