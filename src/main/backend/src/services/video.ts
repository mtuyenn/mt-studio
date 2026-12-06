import {fingerprint,visualSource} from './artifacts';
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

type Scene=Plan['scenes'][number];

async function sceneVisual(s:Scene,scene:string,index:number,start:number,length:number,images:Source[],color:string){
 const selected=images.find(image=>image.id===s.source);
 const visual=await motionProvider.create(selected&&visualSource(selected,s.sourcePage),scene,start,length);
 visual.label=s.screenText?.[0]||s.line.slice(0,64)||'Cảnh '+(index+1);
 return {...visual,backdrop:s.backdrop,text:s.line,tsx:s.tsx,code:s.tsx?await compileScene(s.tsx):undefined,svg:s.svg,background:clipBackground(s.background,color),sounds:s.sounds};
}
export async function video(brand:Brand,channel:Channel,template:Template,p:Plan,images:Source[],report:(n:number)=>Promise<void>,channelProfile?:ChannelProfile|null){
 const t=base(brand,channel,template,true);let start=0;
 for(const [i,s] of p.scenes.entries()){
  const segment=s.line.trim()?await voice(s.line,brand):null;const scene=s.sceneId||'scene-'+(i+1);
  const length=sceneFrames(segment?.frames??0,s.durationSeconds);
  const visual=await sceneVisual(s,scene,i,start,length,images,t.color);
  t.tracks.visual.push({...visual,cues:segment?.cues||[],motionFrames:segment?.frames||length,speechFrames:segment?.frames||length});
  if(segment)t.tracks.voice.push({id:crypto.randomUUID(),scene,start,duration:segment.frames,sourceFrames:segment.frames,offset:0,media:segment.media,label:'Lời đọc '+(i+1)+' · '+segment.voiceUsed,text:s.line,spoken:segment.spoken,volume:1});
  t.tracks.music.push(...(await soundClips(s,start,length,segment?.cues||[])).map(c=>({...c,scene})));start+=length;await report(i+1);
 }
 if(p.musicMood!=='none'){const asset=await audioAsset(p.musicMood||'piano');t.tracks.music.unshift({id:crypto.randomUUID(),scene:'score',start:0,duration:start,sourceFrames:asset.frames,offset:0,media:asset.media,label:asset.title,volume:.22});}
 return appendChannelOutro(t,channelProfile,brand);
}

/** Apply scene-field QA repairs to the assembled generation, retaining existing
 * narration, sound and clip identities wherever their inputs did not change. */
export async function repairSceneMedia(base:TimelineState,before:Plan,after:Plan,images:Source[],brand:Brand){
 const timeline=structuredClone(base);
 const previousEnd=duration(base);
 let shift=0;
 for(const visual of timeline.tracks.visual){
  const scene=after.scenes.find(s=>s.sceneId===visual.scene);
  const old=before.scenes.find(s=>s.sceneId===visual.scene);
  const length=visual.duration;
  const attached=tracks.filter(track=>track!=='visual').flatMap(track=>timeline.tracks[track].filter(clip=>clip.scene===visual.scene));
  for(const clip of [visual,...attached])clip.start+=shift;
  if(!scene||!old||fingerprint(old)===fingerprint(scene))continue;

  const narrationChanged=old.line!==scene.line;
  const voiceClip=timeline.tracks.voice.find(clip=>clip.scene===visual.scene);
  if(narrationChanged){
   const segment=scene.line.trim()?await voice(scene.line,brand):null;
   if(segment){
    const updated={id:voiceClip?.id??crypto.randomUUID(),scene:visual.scene,start:visual.start,duration:segment.frames,sourceFrames:segment.frames,offset:0,media:segment.media,label:'Lời đọc · '+segment.voiceUsed,text:scene.line,spoken:segment.spoken,volume:voiceClip?.volume??1};
    if(voiceClip)Object.assign(voiceClip,updated,{cues:segment.cues});
    else {timeline.tracks.voice.push(updated);timeline.tracks.voice.sort((a,b)=>a.start-b.start);}
   }else timeline.tracks.voice=timeline.tracks.voice.filter(clip=>clip.scene!==visual.scene);
   visual.cues=segment?.cues??[];
  }
  const speech=timeline.tracks.voice.find(clip=>clip.scene===visual.scene)?.duration??0;
  const timingChanged=narrationChanged||old.durationSeconds!==scene.durationSeconds;
  const frames=timingChanged?sceneFrames(speech,scene.durationSeconds):length;
  const rebuilt=await sceneVisual(scene,visual.scene,after.scenes.indexOf(scene),visual.start,frames,images,timeline.color);
  Object.assign(visual,{...rebuilt,id:visual.id,media:rebuilt.media});
  if(timingChanged)visual.motionFrames=visual.speechFrames=speech||frames;
  if(timingChanged||fingerprint(old.sounds??[])!==fingerprint(scene.sounds??[])){
   timeline.tracks.music=timeline.tracks.music.filter(clip=>!(clip.sfx&&clip.scene===visual.scene));
   timeline.tracks.music.push(...(await soundClips(scene,visual.start,frames,visual.cues??[])).map(clip=>({...clip,scene:visual.scene})));
  }
  shift+=frames-length;
 }
 if(shift){
  for(const clip of timeline.tracks.music.filter(clip=>!clip.sfx&&clip.start+clip.duration===previousEnd))clip.duration+=shift;
 }
 return timeline;
}
export function replaceVoice(t:TimelineState,id:string,text:string,segment:Awaited<ReturnType<typeof voice>>,keepSceneLength=false){
 const clip=t.tracks.voice.find(c=>c.id===id);if(!clip)throw Error('Không tìm thấy đoạn giọng đọc');
 const visual=t.tracks.visual.find(c=>c.scene===clip.scene);const oldEnd=visual?visual.start+visual.duration:clip.start+clip.duration;
 const voiceEnd=visual?clip.start-visual.start+segment.frames:segment.frames;
 const newLength=keepSceneLength&&visual?(voiceEnd<=visual.duration?visual.duration:voiceEnd+8):segment.frames+8;
 const delta=newLength-(visual?.duration||clip.duration);const previousLength=duration(t);
 for(const k of tracks)for(const c of t.tracks[k]){
  if(c.id===id)continue;
  if(c.scene===clip.scene&&k==='visual'){c.duration=newLength;c.cues=segment.cues;c.motionFrames=segment.frames;c.speechFrames=segment.frames;c.text=text;}
  else if(c.scene===clip.scene&&c.sfx){
   const cue=c.cuePhrase?resolveCue(segment.cues,c.cuePhrase):undefined;
   if(c.cuePhrase&&!cue){c.duration=0;continue;}
   c.cueTiming=cue;
   c.start=clip.start+(cue?.at??c.cueFallback??Math.max(0,c.start-clip.start));
   c.duration=Math.min(c.sourceFrames||c.duration,Math.max(0,(visual?.start??clip.start)+newLength-c.start));
  }
  else if(c.start>=oldEnd)c.start+=delta;
  else if(k==='music'&&!c.sfx&&c.start+c.duration===previousLength)c.duration+=delta;
 }
 t.tracks.music=t.tracks.music.filter(c=>c.duration>0);
 Object.assign(clip,{cues:segment.cues,label:'Lời đọc · '+segment.voiceUsed,media:segment.media,text,spoken:segment.spoken,offset:0,sourceFrames:segment.frames,duration:segment.frames});return t;
}
