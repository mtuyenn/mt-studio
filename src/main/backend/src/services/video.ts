import {visualSource} from './artifacts';
import {resolveCue} from '../../../../shared/narration';
import {duration,tracks,type Brand,type Channel,type ChannelProfile,type Template,type Plan,type Source,type TimelineState} from '../../../../shared/types';
import {appendChannelOutro} from './channelOutro';
import {voice} from './voice';
import {sceneFrames} from './videoLength';
import {clipBackground} from './validate';
import {base} from './post';
import {motionProvider} from './scene';
import {compileScene} from './sceneCode';
import {audioAsset,soundClips} from './audio';
export async function video(brand:Brand,channel:Channel,template:Template,p:Plan,images:Source[],report:(n:number)=>Promise<void>,channelProfile?:ChannelProfile|null){
 const t=base(brand,channel,template,true);let start=0;
 for(const [i,s] of p.scenes.entries()){
  const segment=s.line.trim()?await voice(s.line,brand):null;const scene=s.sceneId||'scene-'+(i+1);
  const length=sceneFrames(segment?.frames??0,s.durationSeconds);
  const selected=s.source===null?undefined:images.find(x=>x.id===s.source);const image=selected?visualSource(selected,s.sourcePage):undefined;
  const visual=await motionProvider.create(image,scene,start,length);
  visual.label=s.screenText?.[0]||s.line.slice(0,64)||'Cảnh '+(i+1);
  Object.assign(visual,{backdrop:s.backdrop,text:s.line,tsx:s.tsx,code:s.tsx?await compileScene(s.tsx):undefined,svg:s.svg,background:clipBackground(s.background,t.color),cues:segment?.cues||[],motionFrames:segment?.frames||length,speechFrames:segment?.frames||length,sounds:s.sounds});t.tracks.visual.push(visual);
  if(segment)t.tracks.voice.push({id:crypto.randomUUID(),scene,start,duration:segment.frames,sourceFrames:segment.frames,offset:0,media:segment.media,label:'Lời đọc '+(i+1)+' · '+segment.voiceUsed,text:s.line,spoken:segment.spoken,volume:1});
  t.tracks.music.push(...(await soundClips(s,start,length,segment?.cues||[])).map(c=>({...c,scene})));start+=length;await report(i+1);
 }
 if(p.musicMood!=='none'){const asset=await audioAsset(p.musicMood||'piano');t.tracks.music.unshift({id:crypto.randomUUID(),scene:'score',start:0,duration:start,sourceFrames:asset.frames,offset:0,media:asset.media,label:asset.title,volume:.22});}
 return appendChannelOutro(t,channelProfile,brand);
}
export function replaceVoice(t:TimelineState,id:string,text:string,segment:Awaited<ReturnType<typeof voice>>){
 const clip=t.tracks.voice.find(c=>c.id===id);if(!clip)throw Error('Không tìm thấy đoạn giọng đọc');
 const visual=t.tracks.visual.find(c=>c.scene===clip.scene);const oldEnd=visual?visual.start+visual.duration:clip.start+clip.duration;const newLength=segment.frames+8;const delta=newLength-(visual?.duration||clip.duration);const previousLength=duration(t);
 for(const k of tracks)for(const c of t.tracks[k]){
  if(c.id===id)continue;
  if(c.scene===clip.scene&&k==='visual'){c.duration=newLength;c.cues=segment.cues;c.motionFrames=segment.frames;c.speechFrames=segment.frames;c.text=text;}
  else if(c.scene===clip.scene&&c.sfx){const cue=c.cuePhrase?resolveCue(segment.cues,c.cuePhrase):undefined;c.cueTiming=cue;c.start=clip.start+(cue?.at??c.cueFallback??Math.max(0,c.start-clip.start));c.duration=Math.min(c.sourceFrames||c.duration,Math.max(0,clip.start+newLength-c.start));}
  else if(c.start>=oldEnd)c.start+=delta;
  else if(k==='music'&&!c.sfx&&c.start+c.duration===previousLength)c.duration+=delta;
 }
 t.tracks.music=t.tracks.music.filter(c=>c.duration>0);
 Object.assign(clip,{cues:segment.cues,label:'Lời đọc · '+segment.voiceUsed,media:segment.media,text,spoken:segment.spoken,offset:0,sourceFrames:segment.frames,duration:segment.frames});return t;
}
