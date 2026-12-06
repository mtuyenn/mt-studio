import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {transform} from 'esbuild';
import {db,origin} from '../src/config/db';
import {ffprobe,run} from '../src/config/media';
const sdk=await import('@remotion/renderer');
let controller=new AbortController(),shouldCancel=true,rendered=0;
mock.module('../src/services/activity.ts',{exports:{jobSignal:()=>controller.signal}});
mock.module('@remotion/renderer',{exports:{...sdk,renderMedia:async(options:any)=>sdk.renderMedia({...options,onProgress:(progress:any)=>{
 rendered=Math.max(rendered,progress.renderedFrames||0);
 if(shouldCancel&&rendered>0&&!controller.signal.aborted)controller.abort(Error('Stop render fixture'));
 options.onProgress?.(progress);
}})}});
const {renderCachedVideo}=await import('../src/services/renderRanges');
const {compositionBundle}=await import('../src/services/render');
const root=await mkdtemp(path.join(os.tmpdir(),'studio-render-cancel-'));
const code=async(full:boolean)=>(await transform('import {AbsoluteFill} from "remotion";export default function Scene(){'+(full?'const tick=Date.now();':'')+'return <AbsoluteFill style={{background:"#223344"}}/>}',{loader:'tsx',jsx:'automatic',format:'cjs'})).code;
const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#223344',tracks:{visual:[{id:'cancel',scene:'cancel',label:'Fixture',start:0,duration:600,offset:0}],voice:[],music:[],text:[]}};
try{
 const serveUrl=await compositionBundle();
 for(const full of [false,true]){
  controller=new AbortController();rendered=0;timeline.tracks.visual[0].code=await code(full);
  const inputProps={timeline,api:origin},composition=await sdk.selectComposition({serveUrl,id:'Studio',inputProps});
  await assert.rejects(renderCachedVideo(timeline,{serveUrl,inputProps,composition},'rough','fixture',path.join(root,full?'full.mp4':'range.mp4'),[],path.join(root,'cache-'+full)),/Stop render fixture/);
  assert.ok(rendered>0&&rendered<600,'cancellation must interrupt actual frame rendering before the remaining video finishes');
  console.log('PASS actual '+(full?'full':'range')+' Remotion render cancelled after '+rendered+'/600 frames.');
 }
 controller=new AbortController();shouldCancel=false;timeline.tracks.visual[0].duration=6;timeline.tracks.visual[0].code=await code(false);
 const inputProps={timeline,api:origin},composition=await sdk.selectComposition({serveUrl,id:'Studio',inputProps}),output=path.join(root,'next.mp4');
 await renderCachedVideo(timeline,{serveUrl,inputProps,composition},'rough','fixture',output,[],path.join(root,'next-cache'));
 const probe=JSON.parse((await run(ffprobe,['-v','error','-show_entries','stream=nb_frames','-of','json',output],{windowsHide:true})).stdout);
 assert.equal(Number(probe.streams[0].nb_frames),6);
 console.log('PASS the next render produces a real MP4 after cancellation; stopped renders do not poison later work. No AI or project mutation.');
}finally{
 try{assert.equal(path.dirname(root),os.tmpdir());await rm(root,{recursive:true,force:true});}finally{await db.end();}
}
