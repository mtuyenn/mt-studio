import path from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {openBrowser,renderStill,selectComposition} from '@remotion/renderer';
import {storage,origin} from '../config/db';
import {fingerprint,mediaIdentity} from './artifacts';
import {compositionBundle,rendererKey} from './render';
import {RangeRenderError} from './renderRanges';
import {cueReviewFrames} from './frameSampling';
import {duration,type TimelineState} from '../../../../shared/types';
import {withRenderCancellation} from './renderCancellation';
import {jobSignal} from './activity';

/** Execute actual scene code at boundaries, cue windows and interior frames.
 * This detects runtime exceptions; visual approval still uses the encoded MP4. */
export async function preflightScenes(t:TimelineState,clipIds?:ReadonlySet<string>){
 const selected=clipIds?t.tracks.visual.filter(c=>clipIds.has(c.id)):t.tracks.visual;
 if(clipIds&&(!clipIds.size||selected.length!==clipIds.size))throw Error('Không tìm thấy đủ lớp hình cần chạy thử');
 const dir=process.env.STUDIO_PREFLIGHT_CACHE_DIR?path.resolve(process.env.STUDIO_PREFLIGHT_CACHE_DIR):path.join(storage,'runtime/preflight');await mkdir(dir,{recursive:true});
 const renderer=await rendererKey();
 let browser:Awaited<ReturnType<typeof openBrowser>>|undefined;
 let options:Awaited<ReturnType<typeof renderOptions>>|undefined;
 try{
  for(const clip of selected){
   jobSignal()?.throwIfAborted();
   const cueAts=cueReviewFrames(clip,t.fps);
   const local=[...new Set([0,1,Math.floor(clip.duration*.25),Math.floor(clip.duration*.5),Math.floor(clip.duration*.75),clip.duration-1,...cueAts].map(f=>Math.max(0,Math.min(clip.duration-1,f))))].sort((a,b)=>a-b);
   const frames=local.map(f=>clip.start+f);
   const {tracks,...metadata}=t;
   const localText=tracks.text.filter(c=>c.start<clip.start+clip.duration&&c.start+c.duration>clip.start)
    .map(({id:_id,label:_label,...c})=>({...c,start:c.start-clip.start,duration:Math.min(clip.start+clip.duration,c.start+c.duration)-Math.max(clip.start,c.start)}));
   const {id:_id,label:_label,start:_start,...localClip}=clip;
   const visible={...t,tracks:{visual:[clip],text:tracks.text.filter(c=>c.start<clip.start+clip.duration&&c.start+c.duration>clip.start),voice:[],music:[]}};
   const key=fingerprint({version:4,renderer,metadata,compositionFrames:duration(t),clip:localClip,text:localText,local,media:await mediaIdentity(visible)});
   const record=path.join(dir,key+'.json');
   try{if(JSON.parse(await readFile(record,'utf8')).key===key)continue;}catch{}
   options??=await renderOptions(t);browser??=await openBrowser('chrome');
   let idx=0,failure:unknown;
   const worker=async()=>{while(idx<frames.length&&!failure){
    const frame=frames[idx++];
    try{await withRenderCancellation(cancelSignal=>renderStill({...options!,cancelSignal,inputProps:{timeline:visible,api:origin},puppeteerInstance:browser,frame,scale:1/6,imageFormat:'jpeg',output:null}));}
    catch(error){failure??=new RangeRenderError([clip.scene],frame,frame,error);}
   }};
   await Promise.allSettled(Array.from({length:Math.min(3,frames.length)},worker));
   jobSignal()?.throwIfAborted();
   if(failure)throw failure;
   await writeFile(record,JSON.stringify({key,scene:clip.scene,frames:local,at:new Date().toISOString()}));
  }
 }finally{await browser?.close({silent:true});}
}
async function renderOptions(t:TimelineState){
 const serveUrl=await compositionBundle(),inputProps={timeline:t,api:origin};
 const composition=await selectComposition({serveUrl,id:'Studio',inputProps});
 return {serveUrl,inputProps,composition};
}
