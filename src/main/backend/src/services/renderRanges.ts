import {renderMedia,type RenderMediaOptions} from '@remotion/renderer';
import {mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {duration,type Clip,type TimelineState} from '../../../../shared/types';
import {storage,origin} from '../config/db';
import {ffmpeg,ffprobe,run} from '../config/media';
import {fingerprint,fileIdentity,mediaIdentity} from './artifacts';

export class RangeRenderError extends Error {
 constructor(public readonly scenes:string[],public readonly from:number,public readonly to:number,cause:unknown){
  super('Render cảnh '+scenes.join(', ')+' tại frames '+from+'–'+to+': '+(cause as Error).message,{cause});
 }
}
type Options=Pick<RenderMediaOptions,'serveUrl'|'inputProps'|'composition'>;
const inFlight=new Map<string,Promise<{file:string;hash:string;frames:number}>>();
async function valid(file:string,key:string){
 try{const receipt=JSON.parse(await readFile(file+'.json','utf8'));return receipt.key===key&&receipt.hash===await fileIdentity(file)?receipt:null;}catch{return null;}
}
export async function renderResources(){
 const root=path.join(storage,'templates/pro-fonts');
 return Promise.all((await readdir(root)).filter(f=>/\.(css|ttf|woff2?)$/.test(f)).sort().map(async f=>({file:f,hash:await fileIdentity(path.join(root,f))})));
}
function raster(c:Clip){const {id,label,tsx,sounds,...props}=c;return props;}
function cacheable(t:TimelineState){return t.tracks.visual.every(c=>{
 const source=(c.code||c.svg||'').replace(/https?:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xhtml)/g,'');
 return !(/\b(?:Date|performance|window|document|globalThis|navigator|localStorage|sessionStorage|fetch|XMLHttpRequest|WebSocket|useEffect|useState|staticFile|setTimeout|setInterval|requestAnimationFrame|queueMicrotask|animate|animation|animationName|animationDuration|transition|transitionDuration)\b|Math\.random|https?:|\/media\//.test(source));
 });}
/** Render contiguous ranges in the ORIGINAL full composition's frame domain.
 * Audio is mixed once globally, preserving ducking and avoiding AAC chunk gaps. */
export async function renderCachedVideo(t:TimelineState,options:Options,quality:'rough'|'final',renderer:string,output:string){
 const scale=quality==='rough'?1/3:1,crf=quality==='rough'?30:18;
 const common={...options,concurrency:2,timeoutInMilliseconds:90000,...(process.env.REMOTION_LICENSE_KEY?{licenseKey:process.env.REMOTION_LICENSE_KEY}:{})};
 if(!cacheable(t)){
  await renderMedia({...common,codec:'h264',audioCodec:'aac',audioBitrate:'192k',crf,scale,pixelFormat:'yuv420p',outputLocation:output});
  return {ranges:[],fallback:'Scene has untracked effects, dynamic assets or environmental inputs; range reuse disabled'};
 }
 const cache=path.join(storage,'exports/ranges');await mkdir(cache,{recursive:true});
 const total=duration(t),{tracks,...metadata}=t,global={...metadata,total,origin,fonts:await renderResources()};
 const bounds=[...new Set([0,total,...tracks.visual.flatMap(c=>[c.start,c.start+c.duration])])].filter(f=>f>=0&&f<=total).sort((a,b)=>a-b);
 const ranges=[];
 for(let i=0;i<bounds.length-1;i++){
  const start=bounds[i],end=bounds[i+1]-1;if(end<start)continue;
  const overlaps=(c:Clip)=>c.start<=end&&c.start+c.duration>start;
  const visual=tracks.visual.filter(overlaps),text=tracks.text.filter(overlaps);
  const visible={...t,tracks:{visual,text,voice:[],music:[]}};
  const key=fingerprint({renderer,quality,scale,crf,global,start,end,visual:visual.map(raster),text:text.map(raster),media:await mediaIdentity(visible)});
  const file=path.join(cache,key+'.mp4');let receipt=await valid(file,key),reused=!!receipt;
  if(!receipt){
   let pending=inFlight.get(key);
   if(!pending){pending=(async()=>{const work=await mkdtemp(path.join(cache,'work-'));try{
    const temp=path.join(work,'range.mp4');
    try{await renderMedia({...common,codec:'h264',muted:true,crf,scale,pixelFormat:'yuv420p',outputLocation:temp,frameRange:[start,end]});}
    catch(error){throw new RangeRenderError(visual.map(c=>c.scene),start,end,error);}
    const probe=JSON.parse((await run(ffprobe,['-v','error','-show_entries','stream=codec_type,nb_frames','-of','json',temp],{windowsHide:true})).stdout);
    const frames=Number(probe.streams.find((s:any)=>s.codec_type==='video')?.nb_frames);if(frames!==end-start+1)throw Error('Rendered range frame count mismatch');
    const item={key,file,hash:await fileIdentity(temp),frames};await rename(temp,file);await writeFile(file+'.json',JSON.stringify(item));return item;
   }finally{await rm(work,{recursive:true,force:true});}})().finally(()=>inFlight.delete(key));inFlight.set(key,pending);}
   receipt=await pending;
  }
  ranges.push({...receipt,start,end,scenes:visual.map(c=>c.scene),reused});
 }
 const work=await mkdtemp(path.join(cache,'mux-'));
 try{
  const list=path.join(work,'concat.txt');await writeFile(list,ranges.map(r=>"file '"+r.file.replaceAll('\\','/').replaceAll("'","'\\''")+"'").join('\n'));
  const hasAudio=tracks.voice.length+tracks.music.length>0;
  const audio=path.join(work,'mix.wav');if(hasAudio)await renderMedia({...common,codec:'wav',audioCodec:'pcm-16',outputLocation:audio,enforceAudioTrack:true});
  await run(ffmpeg,['-y','-loglevel','error','-f','concat','-safe','0','-i',list,...(hasAudio?['-i',audio,'-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','192k']:['-an']),'-c:v','copy','-frames:v',String(total),'-t',String(total/t.fps),'-movflags','+faststart',output],{windowsHide:true,timeout:120000});
  return {ranges,audio:hasAudio?'Global Remotion PCM mix, encoded once to AAC':'none'};
 }finally{await rm(work,{recursive:true,force:true});}
}
