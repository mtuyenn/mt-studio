import {createHash} from 'node:crypto';
import {estimatedCues,type NarrationCue} from '../../../../shared/narration';

export const localTimingVersion='vieneu-utterances-v1';
interface UtteranceEvidence {
 version:typeof localTimingVersion;spoken:string;sampleRate:number;samples:number;pcmHash:string;
 utterances:{text:string;startSample:number;endSample:number;pcmHash:string}[];
}
const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
const canonicalText=(text:string)=>text.normalize('NFC').trim().replace(/\s+/gu,' ');
/** Only exact, independently synthesized PCM containers are admitted here.
 * Neither duration, ASR, VAD nor a guessed text partition can mint an anchor. */
export function narrationTiming(spoken:string,wav:Buffer,frames:number,native:NarrationCue[]=[],input?:unknown){
 const audioHash=hash(wav);
 if(native.length)return {audioHash,cues:native.map(c=>({...c,audioHash,evidence:(c.evidence||'Native provider boundary')+'; WAV SHA-256 '+audioHash})),timingNote:'Native provider boundaries preserved'};
 try{
  const e=input as UtteranceEvidence;
  if(!e||e.version!==localTimingVersion||canonicalText(e.spoken)!==canonicalText(spoken)||!Array.isArray(e.utterances)||!e.utterances.length)throw Error('No matching synthesis utterance evidence');
  if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')throw Error('Expected PCM WAV');
  let pcm:Buffer|undefined,rate=0;
  for(let p=12;p+8<=wav.length;){const size=wav.readUInt32LE(p+4),end=p+8+size;if(end>wav.length)throw Error('Truncated WAV chunk');
   const tag=wav.toString('ascii',p,p+4);
   if(tag==='fmt '){if(size<16||wav.readUInt16LE(p+8)!==1||wav.readUInt16LE(p+10)!==1||wav.readUInt16LE(p+22)!==16)throw Error('Expected mono PCM16');rate=wav.readUInt32LE(p+12);}
   if(tag==='data'){if(pcm)throw Error('Multiple PCM data chunks');pcm=wav.subarray(p+8,end);}p=end+(size%2);
  }
  if(!pcm||pcm.length%2||rate!==e.sampleRate||rate<8000||rate>192000||pcm.length/2!==e.samples||hash(pcm)!==e.pcmHash)throw Error('Utterance evidence does not match final WAV samples');
  if(canonicalText(e.utterances.map(u=>u.text).join(' '))!==canonicalText(spoken))throw Error('Incomplete utterance text coverage');
  let previous=0;
  const cues:NarrationCue[]=e.utterances.map((u,i)=>{
   if(!u.text.trim()||!Number.isSafeInteger(u.startSample)||!Number.isSafeInteger(u.endSample)||u.startSample<previous||u.endSample<=u.startSample||u.endSample>e.samples||(i===0&&u.startSample!==0)||u.startSample-previous>rate)throw Error('Invalid utterance sample bounds');
   if(pcm!.subarray(previous*2,u.startSample*2).some(b=>b!==0)||hash(pcm!.subarray(u.startSample*2,u.endSample*2))!==u.pcmHash)throw Error('Utterance or gap bytes changed');
   previous=u.endSample;
   return {word:u.text,at:Math.round(u.startSample*30/rate),end:Math.round(u.endSample*30/rate),provenance:'verified-anchor',granularity:'utterance',audioHash,
    anchor:{kind:'synthesis-utterance',sampleRate:rate,startSample:u.startSample,endSample:u.endSample,pcmHash:u.pcmHash},
    evidence:'Byte-verified separately synthesized utterance container start, including any leading silence; NOT an internal word or acoustic-onset measurement. Frame rounded within 1/2 frame; WAV SHA-256 '+audioHash};
  });
  if(previous!==e.samples)throw Error('Uncovered final WAV samples');
  return {audioHash,cues,timingEvidence:e,timingNote:'Verified utterance containers only; internal phrase positions remain estimates'};
 }catch(error){
  return {audioHash,cues:estimatedCues(spoken,frames).map(c=>({...c,audioHash,evidence:c.evidence+'; WAV SHA-256 '+audioHash})),timingNote:error instanceof Error?error.message:'Utterance evidence unavailable'};
 }
}
