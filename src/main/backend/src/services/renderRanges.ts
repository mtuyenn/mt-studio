import {renderMedia,type RenderMediaOptions} from '@remotion/renderer';
import {mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {duration,type Clip,type TimelineState} from '../../../../shared/types';
import {storage,origin} from '../config/db';
import {ffmpeg,ffprobe,run} from '../config/media';
import {fingerprint,fileIdentity,mediaIdentity} from './artifacts';
import {replaceAssignedSourceLiteral} from '../../../../shared/sceneSource';
import {withRenderCancellation} from './renderCancellation';
import {jobSignal} from './activity';

export class RangeRenderError extends Error {
 constructor(public readonly scenes:string[],public readonly from:number,public readonly to:number,cause:unknown){
  super('Render cảnh '+scenes.join(', ')+' tại frames '+from+'–'+to+': '+(cause as Error).message,{cause});
 }
}
type Options=Pick<RenderMediaOptions,'serveUrl'|'inputProps'|'composition'|'chromiumOptions'>;
const inFlight=new Map<string,Promise<{file:string;hash:string;frames:number}>>();
async function valid(file:string,key:string){
 try{const receipt=JSON.parse(await readFile(file+'.json','utf8'));return receipt.key===key&&receipt.hash===await fileIdentity(file)?receipt:null;}catch{return null;}
}
export async function renderResources(){
 const root=path.join(storage,'templates/pro-fonts');
 return Promise.all((await readdir(root)).filter(f=>/\.(css|ttf|woff2?)$/.test(f)).sort().map(async f=>({file:f,hash:await fileIdentity(path.join(root,f))})));
}
async function mixedAudio(t:TimelineState,common:Options&{concurrency:number;timeoutInMilliseconds:number},renderer:string,cache:string){
 const audio={...t,tracks:{visual:[],text:[],voice:t.tracks.voice,music:t.tracks.music}};
 const key=fingerprint({kind:'pcm-v2',renderer,origin,frames:duration(t),audio,media:await mediaIdentity(audio)});
 const file=path.join(cache,'audio-'+key+'.wav');
 if(await valid(file,key))return {file,reused:true};
 let pending=inFlight.get(file);
 const reused=!!pending;
 if(!pending){
  pending=(async()=>{
   const work=await mkdtemp(path.join(cache,'audio-work-'));
   try{
    const temp=path.join(work,'mix.wav');
    await withRenderCancellation(cancelSignal=>renderMedia({...common,cancelSignal,codec:'wav',audioCodec:'pcm-16',outputLocation:temp,enforceAudioTrack:true}));
    const receipt={key,file,hash:await fileIdentity(temp),frames:duration(t)};
    await rename(temp,file);
    await writeFile(file+'.json',JSON.stringify(receipt));
    return receipt;
   }finally{await rm(work,{recursive:true,force:true});}
  })().finally(()=>inFlight.delete(file));
  inFlight.set(file,pending);
 }
 await pending;
 return {file,reused};
}
function raster(c:Clip){const {id,label,tsx,sounds,...props}=c;return props;}
function sceneCodeForCache(c:Clip){
 const code=c.code?replaceAssignedSourceLiteral(c.code,c.media,'tracked-source'):c.svg||'';
 return code.replace(/https?:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xhtml)/g,'');
}
const globalInputs=/\b(?:Date|performance|window|document|globalThis|navigator|localStorage|sessionStorage|fetch|XMLHttpRequest|WebSocket|useEffect|useLayoutEffect|staticFile|setTimeout|setInterval|requestAnimationFrame|queueMicrotask|animate|animation|animationName|animationDuration|transition|transitionDuration)\b|Math\.random|https?:|\/media\//;
const sceneState=/\b(?:useState|useReducer)\b/;
export function requiresFullRender(clip:Clip){
 const code=sceneCodeForCache(clip);
 return globalInputs.test(code)||/\b(?:getInputProps|Internals)\b/.test(code);
}
export type RangeSnapshot={key:string;hash:string};
/** Render contiguous ranges in the ORIGINAL full composition's frame domain.
 * Audio is mixed once globally, preserving ducking and avoiding AAC chunk gaps. */
export async function renderCachedVideo(t:TimelineState,options:Options,quality:'rough'|'final',renderer:string,output:string,snapshots:RangeSnapshot[]=[],cache=path.join(storage,'exports/ranges')){
 jobSignal()?.throwIfAborted();
 const scale=quality==='rough'?1/3:1,crf=quality==='rough'?30:18;
 const renderTabs=Math.min(4,Math.max(2,Math.floor(availableParallelism()/2)));
 // On Windows the SDK's parallel encoder can emit an unhandled EPIPE when
 // cancelled mid-frame. Encode after capture for cancellable owned jobs.
 const common={...options,concurrency:renderTabs,timeoutInMilliseconds:90000,...(jobSignal()&&process.platform==='win32'?{disallowParallelEncoding:true}:{}),...(process.env.REMOTION_LICENSE_KEY?{licenseKey:process.env.REMOTION_LICENSE_KEY}:{})};
 if(t.tracks.visual.some(requiresFullRender)){
  await withRenderCancellation(cancelSignal=>renderMedia({...common,cancelSignal,codec:'h264',audioCodec:'aac',audioBitrate:'192k',crf,scale,pixelFormat:'yuv420p',outputLocation:output}));
  return {ranges:[],fallback:'Scene has untracked effects, dynamic assets or environmental inputs; range reuse disabled'};
 }
 await mkdir(cache,{recursive:true});
 const stateful=new Set(t.tracks.visual.filter(clip=>sceneState.test(sceneCodeForCache(clip))));
 const total=duration(t),{tracks,...metadata}=t,global={...metadata,total,origin,fonts:await renderResources()};
 const bounds=[...new Set([0,total,...tracks.visual.flatMap(c=>[c.start,c.start+c.duration])])].filter(f=>f>=0&&f<=total).sort((a,b)=>a-b);
 const ranges=[];
 for(let i=0;i<bounds.length-1;i++){
  jobSignal()?.throwIfAborted();
  const start=bounds[i],end=bounds[i+1]-1;if(end<start)continue;
  const overlaps=(c:Clip)=>c.start<=end&&c.start+c.duration>start;
  const visual=tracks.visual.filter(overlaps),text=tracks.text.filter(overlaps);
  const visible={...t,tracks:{visual,text,voice:[],music:[]}};
  const persist=!visual.some(clip=>stateful.has(clip));
  const key=fingerprint({renderer,quality,scale,crf,global,start,end,visual:visual.map(raster),text:text.map(raster),media:await mediaIdentity(visible)});
  const file=path.join(cache,key+'.mp4');
  let receipt=persist?await valid(file,key):null;
  if(!persist){
   const prior=snapshots.find(range=>range.key===key);
   if(prior&&/^[0-9a-f]{64}$/.test(prior.hash)){
    const retained=path.join(cache,'snapshot-'+key+'-'+prior.hash+'.mp4');
    if(await fileIdentity(retained).catch(()=>null)===prior.hash)
     receipt={key,file:retained,hash:prior.hash,frames:end-start+1};
   }
  }
  const reused=!!receipt;
  if(!receipt){
   const renderRange=async()=>{const work=await mkdtemp(path.join(cache,'work-'));try{
    const temp=path.join(work,'range.mp4');
    try{await withRenderCancellation(cancelSignal=>renderMedia({...common,cancelSignal,codec:'h264',muted:true,crf,scale,pixelFormat:'yuv420p',outputLocation:temp,frameRange:[start,end]}));}
    catch(error){jobSignal()?.throwIfAborted();throw new RangeRenderError(visual.map(c=>c.scene),start,end,error);}
    const probe=JSON.parse((await run(ffprobe,['-v','error','-show_entries','stream=codec_type,nb_frames','-of','json',temp],{windowsHide:true,signal:jobSignal()})).stdout);
    const frames=Number(probe.streams.find((s:any)=>s.codec_type==='video')?.nb_frames);if(frames!==end-start+1)throw Error('Rendered range frame count mismatch');
    const hash=await fileIdentity(temp);
    const item={key,file:persist?file:path.join(cache,'snapshot-'+key+'-'+hash+'.mp4'),hash,frames};await rename(temp,item.file);
    if(persist)await writeFile(file+'.json',JSON.stringify(item));
    return item;
   }finally{await rm(work,{recursive:true,force:true});}};
   if(!persist)receipt=await renderRange();
   else{
    let pending=inFlight.get(file);
    if(!pending){pending=renderRange().finally(()=>inFlight.delete(file));inFlight.set(file,pending);}
    receipt=await pending;
   }
  }
  ranges.push({...receipt,start,end,scenes:visual.map(c=>c.scene),reused,...(!persist?{snapshot:true}:{})});
 }
 const work=await mkdtemp(path.join(cache,'mux-'));
 try{
  const list=path.join(work,'concat.txt');await writeFile(list,ranges.map(r=>"file '"+r.file.replaceAll('\\','/').replaceAll("'","'\\''")+"'").join('\n'));
  const audio=tracks.voice.length+tracks.music.length>0?await mixedAudio(t,common,renderer,cache):undefined;
  await run(ffmpeg,['-y','-loglevel','error','-f','concat','-safe','0','-i',list,...(audio?['-i',audio.file,'-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','192k']:['-an']),'-c:v','copy','-frames:v',String(total),'-t',String(total/t.fps),'-movflags','+faststart',output],{windowsHide:true,timeout:120000,signal:jobSignal()});
  return {ranges:ranges.map(({file,...range})=>({...range,...(path.dirname(file)===cache?{file}:{})})),audio:audio?'Global Remotion PCM mix, encoded once to AAC':'none',audioReused:audio?.reused};
 }finally{await rm(work,{recursive:true,force:true});}
}
