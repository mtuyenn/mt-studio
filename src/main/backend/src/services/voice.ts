import {spokenRomanHeadings,type NarrationCue} from '../../../../shared/narration';
import {checkFFmpeg,ffmpeg,ffprobe} from '../config/media';
import {existsSync} from 'node:fs';
import {writeFile,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import type {Brand} from '../../../../shared/types';
import {storage} from '../config/db';
import {run} from './ingest';
import {voices} from '../../../../shared/voices';
import {narrationTiming,localTimingVersion} from './narrationTiming';
export interface VoiceProvider {synthesize(spoken:string,voice:string,file:string):Promise<unknown>}
export function pronounce(text:string,dict:Brand['dictionary']){
 const keys=Object.keys(dict).sort((a,b)=>b.length-a.length);
 if(!keys.length)return spokenRomanHeadings(text);
 const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const replaced=text.replace(new RegExp('(?<![\\p{L}\\p{N}])('+keys.map(escape).join('|')+')(?![\\p{L}\\p{N}])','giu'),match=>dict[keys.find(k=>k.toLowerCase()===match.toLowerCase())!]||match);
 return spokenRomanHeadings(replaced);
}
const windows:VoiceProvider={async synthesize(spoken,id,file){const txt=file+'.txt';await writeFile(txt,spoken,'utf8');try{await run('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/speak.ps1',txt,file,id],{timeout:60000,windowsHide:true});}finally{await rm(txt,{force:true});}}};
const edgeNeural={async synthesize(spoken:string,voiceId:string,file:string){
 const targetVoice=voiceId&&voiceId.startsWith('vi-VN-')?voiceId:'vi-VN-HoaiMyNeural';
 const result=await run(process.env.PYTHON||'python',['scripts/edge-speech.py',spoken,targetVoice,file],{timeout:60000,windowsHide:true,env:{...process.env,PYTHONUTF8:'1'}});
 return JSON.parse(result.stdout) as {word:string;at:number}[];
}};
let localQueue:Promise<void>=Promise.resolve();
const localVietnamese:VoiceProvider={async synthesize(spoken,id,file){
 if(!voices.some(voice=>voice.provider==='vieneu'&&voice.id===id))throw Error('Mã giọng VieNeu không hợp lệ');
 const task=localQueue.then(async()=>{
  const python=process.env.LOCAL_VOICE_PYTHON||path.resolve('../../../.venv-voice/Scripts/python.exe');
  if(!existsSync(python))throw Error('Chạy scripts/install-local-voices.ps1 để cài bộ giọng VieNeu');
  const txt=file+'.txt';
  await writeFile(txt,spoken,'utf8');
  try{
   await run(python,['scripts/local-voice.py','--voice',id,'--text-file',txt,'--output',file],{
    timeout:180000,windowsHide:true,maxBuffer:2000000,env:{...process.env,PYTHONUTF8:'1',HF_HUB_OFFLINE:'1'},
   });
  }finally{await rm(txt,{force:true});}
  try{return JSON.parse(await readFile(file+'.anchors.json','utf8')) as unknown;}catch{return undefined;}
 });
 localQueue=task.then(()=>{},()=>{});
 return task;
}};
const commercial:VoiceProvider={async synthesize(text,voice,file){
 const url=process.env.VOICE_API_URL;if(!url)throw Error('Thiếu VOICE_API_URL');
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(process.env.VOICE_API_KEY||'')},body:JSON.stringify({text,voice,language:'vi-VN'}),signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw Error('Voice API HTTP '+r.status);await writeFile(file,new Uint8Array(await r.arrayBuffer()));
}};

export function voiceCacheFiles(text:string,brand:Brand,override?:string){
 const spoken=override?.trim()||pronounce(text,brand.dictionary),identity=[spoken,brand.voice,process.env.VOICE_PROVIDER||'auto'];
 return [identity,...(brand.voice.startsWith('vieneu-')?[[...identity,localTimingVersion]]:[])].map(input=>path.join(storage,'voice',createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0,32)+'.wav'));
}
async function synthesize(text:string,brand:Brand,override?:string){
 const spoken=override?.trim()||pronounce(text,brand.dictionary);const identity=[spoken,brand.voice,process.env.VOICE_PROVIDER||'auto'];
 const legacy=createHash('sha256').update(JSON.stringify(identity)).digest('hex').slice(0,32);
 // Keep existing WAVs (and their honest estimates) reusable. New utterance
 // construction must never replace a held draft's audio just to upgrade timing.
 if(brand.voice.startsWith('vieneu-')&&!(existsSync(path.join(storage,'voice',legacy+'.wav'))&&existsSync(path.join(storage,'voice',legacy+'.wav.json'))))identity.push(localTimingVersion);
 const id=createHash('sha256').update(JSON.stringify(identity)).digest('hex').slice(0,32);
 const mp3=path.join(storage,'voice',id+'.part');const name=id+'.wav';const wav=path.join(storage,'voice',name);
 const metadata=wav+'.json';
 if(existsSync(wav)&&existsSync(metadata)){const saved=JSON.parse(await readFile(metadata,'utf8'));const bytes=await readFile(wav);if(saved.audioHash&&saved.audioHash!==createHash('sha256').update(bytes).digest('hex'))throw Error('Cached narration bytes no longer match their timing evidence');
  if(brand.voice.startsWith('vieneu-')||saved.timingEvidence)return {...saved,...narrationTiming(spoken,bytes,saved.frames,[],saved.timingEvidence)};
  return {...saved,cues:(saved.cues as NarrationCue[]).map(c=>({...c,provenance:c.provenance||'estimate',granularity:c.granularity||'token',evidence:c.evidence||'Legacy timing; measurement provenance unavailable'}))} as {spoken:string;cues:NarrationCue[];voiceUsed:string;media:string;frames:number};}
 try{
 await checkFFmpeg();
 let cues:NarrationCue[]=[];
 let utteranceEvidence:unknown;
 let voiceUsed=brand.voice;
 const mode=process.env.VOICE_PROVIDER||'auto';
 if(brand.voice.startsWith('vieneu-')){
  utteranceEvidence=await localVietnamese.synthesize(spoken,brand.voice,mp3);
 }else if(mode==='http'){
  await commercial.synthesize(spoken,brand.voice,mp3);
 }else if(mode==='windows'||brand.voice==='windows-vi-VN'){
  voiceUsed='windows-vi-VN';
  await windows.synthesize(spoken,voiceUsed,mp3);
 }else{
  try{
   cues=(await edgeNeural.synthesize(spoken,brand.voice,mp3)).map(c=>({...c,provenance:'native',granularity:'word',evidence:'Edge WordBoundary for synthesized audio'}));
  }catch(error){
   if(mode!=='auto'||process.platform!=='win32'||brand.voice.startsWith('vi-VN-'))throw error;
   voiceUsed='windows-vi-VN';
   await windows.synthesize(spoken,voiceUsed,mp3);
  }
 }
 // Keep local PCM samples intact so the final file can verify every container.
 await run(ffmpeg,['-y','-loglevel','error','-i',mp3,'-ar',brand.voice.startsWith('vieneu-')?'48000':'44100','-ac','1','-c:a','pcm_s16le',wav],{windowsHide:true});
 const r=await run(ffprobe,['-v','error','-show_entries','format=duration','-of','default=nk=1:nw=1',wav],{windowsHide:true});
 const frames=Math.ceil(Number(r.stdout.trim())*30);if(!(frames>0))throw Error('Tệp âm thanh trống');
 const timing=narrationTiming(spoken,await readFile(wav),frames,cues,utteranceEvidence);
 const result={spoken,voiceUsed,media:'/media/voice/'+name,frames,...timing};await writeFile(metadata,JSON.stringify(result));return result;
 }catch(e){await rm(wav,{force:true});throw Error('Tạo giọng đọc thất bại với '+brand.voice+'. '+(e instanceof Error?e.message.slice(-350):''));}finally{await rm(mp3,{force:true});await rm(mp3+'.anchors.json',{force:true});}
}
export async function music(){return (await (await import('./audio')).audioAsset('piano')).media;}
const inFlight=new Map<string,ReturnType<typeof synthesize>>();
export function voice(text:string,brand:Brand,override?:string){
 const key=JSON.stringify([override?.trim()||pronounce(text,brand.dictionary),brand.voice,process.env.VOICE_PROVIDER||'auto']);
 let pending=inFlight.get(key);if(!pending){pending=synthesize(text,brand,override).finally(()=>inFlight.delete(key));inFlight.set(key,pending);}return pending;
}
