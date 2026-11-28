import path from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {openBrowser,renderStill,selectComposition} from '@remotion/renderer';
import {storage,origin} from '../config/db';
import {fingerprint,mediaIdentity} from './artifacts';
import {compositionBundle,rendererKey} from './render';
import {RangeRenderError} from './renderRanges';
import {cueReviewFrames} from './frameSampling';
import type {TimelineState} from '../../../../shared/types';

/** Execute actual scene code at boundaries, cue windows and interior frames.
 * This detects runtime exceptions; visual approval still uses the encoded MP4. */
export async function preflightScenes(t:TimelineState){
 const dir=path.join(storage,'runtime/preflight');await mkdir(dir,{recursive:true});
 const renderer=await rendererKey();
 let browser:Awaited<ReturnType<typeof openBrowser>>|undefined;
 let options:Awaited<ReturnType<typeof renderOptions>>|undefined;
 try{
  for(const clip of t.tracks.visual){
   const local=[0,1,Math.floor(clip.duration*.18),Math.floor(clip.duration*.72),clip.duration-1,...cueReviewFrames(clip,t.fps)];
   const frames=[...new Set(local.map(f=>clip.start+Math.max(0,Math.min(clip.duration-1,f))))].sort((a,b)=>a-b);
   const {tracks,...metadata}=t;
   const visible={...t,tracks:{visual:[clip],text:tracks.text.filter(c=>c.start<clip.start+clip.duration&&c.start+c.duration>clip.start),voice:[],music:[]}};
   const key=fingerprint({version:1,renderer,metadata,clip,text:visible.tracks.text,frames,media:await mediaIdentity(visible)});
   const record=path.join(dir,key+'.json');
   try{if(JSON.parse(await readFile(record,'utf8')).key===key)continue;}catch{}
   options??=await renderOptions(t);browser??=await openBrowser('chrome');
   for(const frame of frames){
    try{await renderStill({...options,puppeteerInstance:browser,frame,scale:1/6,imageFormat:'jpeg',output:null});}
    catch(error){throw new RangeRenderError([clip.scene],frame,frame,error);}
   }
   await writeFile(record,JSON.stringify({key,scene:clip.scene,frames,at:new Date().toISOString()}));
  }
 }finally{await browser?.close({silent:true});}
}
async function renderOptions(t:TimelineState){
 const serveUrl=await compositionBundle(),inputProps={timeline:t,api:origin};
 const composition=await selectComposition({serveUrl,id:'Studio',inputProps});
 return {serveUrl,inputProps,composition};
}
