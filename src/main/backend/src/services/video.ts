import {duration,tracks,type Brand,type Channel,type Template,type Plan,type Source,type TimelineState} from '../../../../shared/types';
import {voice} from './voice';
import {base} from './post';
import {motionProvider} from './scene';
import {compileScene} from './sceneCode';
import {audioAsset,soundClips} from './audio';
export async function video(brand:Brand,channel:Channel,template:Template,p:Plan,images:Source[],report:(n:number)=>Promise<void>){
 const t=base(brand,channel,template,true);let start=0;
 for(const [i,s] of p.scenes.entries()){
  const segment=s.line.trim()?await voice(s.line,brand):null;const scene='scene-'+(i+1);
  const length=Math.max(segment?.frames||1,Math.ceil((s.durationSeconds??(segment?segment.frames/30+.25:3))*30));
  const image=s.source===null?undefined:images.find(x=>x.id===s.source);
  const visual=await motionProvider.create(image,scene,start,length);
  visual.label=s.screenText?.[0]||s.line.slice(0,64)||'Cảnh '+(i+1);
  Object.assign(visual,{text:s.line,tsx:s.tsx,code:s.tsx?await compileScene(s.tsx):undefined,svg:s.svg,background:s.background,cues:segment?.cues||[],motionFrames:segment?.frames||length});t.tracks.visual.push(visual);
  if(segment)t.tracks.voice.push({id:crypto.randomUUID(),scene,start,duration:segment.frames,sourceFrames:segment.frames,offset:0,media:segment.media,label:'Lời đọc '+(i+1)+' · '+segment.voiceUsed,text:s.line,spoken:segment.spoken,volume:1});
  t.tracks.music.push(...(await soundClips(s,start,length,segment?.cues||[])).map(c=>({...c,scene})));start+=length;await report(i+1);
 }
 if(p.musicMood!=='none'){const asset=await audioAsset(p.musicMood||'piano');t.tracks.music.unshift({id:crypto.randomUUID(),scene:'score',start:0,duration:start,sourceFrames:asset.frames,offset:0,media:asset.media,label:asset.title,volume:.22});}
 return t;
}
export function replaceVoice(t:TimelineState,id:string,text:string,segment:Awaited<ReturnType<typeof voice>>){
 const clip=t.tracks.voice.find(c=>c.id===id);if(!clip)throw Error('Không tìm thấy đoạn giọng đọc');
 const visual=t.tracks.visual.find(c=>c.scene===clip.scene);const oldEnd=visual?visual.start+visual.duration:clip.start+clip.duration;const newLength=segment.frames+8;const delta=newLength-(visual?.duration||clip.duration);const previousLength=duration(t);
 for(const k of tracks)for(const c of t.tracks[k]){
  if(c.id===id)continue;
  if(c.scene===clip.scene&&k==='visual'){c.duration=newLength;c.cues=segment.cues;c.motionFrames=segment.frames;c.text=text;}
  else if(c.start>=oldEnd)c.start+=delta;
  else if(k==='music'&&!c.sfx&&c.start+c.duration===previousLength)c.duration+=delta;
 }
 Object.assign(clip,{label:'Lời đọc · '+segment.voiceUsed,media:segment.media,text,spoken:segment.spoken,offset:0,sourceFrames:segment.frames,duration:segment.frames});return t;
}
