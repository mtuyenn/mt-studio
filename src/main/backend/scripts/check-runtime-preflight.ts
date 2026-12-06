import assert from 'node:assert/strict';
import {transform} from 'esbuild';
import {preflightScenes} from '../src/services/preflight';
import {RangeRenderError} from '../src/services/renderRanges';
import {db,storage} from '../src/config/db';
import {ffmpeg,run} from '../src/config/media';
import {rm,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const t:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#000000',tracks:{visual:[],voice:[],music:[],text:[]}};
const bad='import {Reveal} from "@studio/video";export default function Scene(){return <Reveal from="bottom">Test</Reveal>}';
const name='preflight-assigned-'+crypto.randomUUID()+'.png';
const local=path.join(storage,'uploads',name);
const scene='runtime-regression-'+crypto.randomUUID();
const previousCache=process.env.STUDIO_PREFLIGHT_CACHE_DIR,cache=await mkdtemp(path.join(tmpdir(),'studio-runtime-check-'));
process.env.STUDIO_PREFLIGHT_CACHE_DIR=cache;
try{
 const clip={id:scene,scene,start:0,duration:8,offset:0,label:'Test',code:(await transform(bad,{loader:'tsx',jsx:'automatic',format:'cjs'})).code};
 t.tracks.visual=[clip];
 await assert.rejects(preflightScenes(t),(e:any)=>e instanceof RangeRenderError&&e.scenes[0]===clip.scene&&/inputRange/.test(e.message));
 clip.code=(await transform(bad.replace('from="bottom"','from={0}'),{loader:'tsx',jsx:'automatic',format:'cjs'})).code;
 await preflightScenes(t);
 await preflightScenes(t);
 console.log('PASS actual Remotion preflight catches invalid Reveal before MP4, retains scene attribution, accepts valid numeric timing and cached repeat.');
 const fullContext='import {useVideoConfig} from "remotion";export default function Scene(){if(useVideoConfig().durationInFrames!==16)throw new Error("Lost composition duration");return <div/>}';
 t.tracks.visual=[{...clip,code:(await transform(fullContext,{loader:'tsx',jsx:'automatic',format:'cjs'})).code},{...clip,id:scene+'-other',start:8,code:(await transform(bad,{loader:'tsx',jsx:'automatic',format:'cjs'})).code}];
 await preflightScenes(t,new Set([clip.id]));
 await assert.rejects(preflightScenes(t,new Set([scene+'-other'])),(e:any)=>e instanceof RangeRenderError);
 await assert.rejects(preflightScenes(t,new Set(['missing'])),/Không tìm thấy/);
 console.log('PASS actual selected-layer runtime check preserves full composition duration, executes only the chosen clip and rejects a missing target.');
 await run(ffmpeg,['-y','-loglevel','error','-f','lavfi','-i','color=green:s=32x32','-frames:v','1',local],{windowsHide:true});
 const media='/media/uploads/'+name;
 const anchored='import {Img} from "remotion";const SOURCE='+JSON.stringify(media)+';export default function Scene(){return <Img src={SOURCE}/>;}';
 t.tracks.visual=[{...clip,media,code:(await transform(anchored,{loader:'tsx',jsx:'automatic',format:'cjs'})).code}];
 await preflightScenes(t);
 console.log('PASS actual Remotion loads an assigned image referenced by a legacy relative path from the Studio media server.');
}finally{
 try{
  await rm(local,{force:true});assert.equal(path.dirname(path.resolve(cache)),path.resolve(tmpdir()));assert.ok(path.basename(cache).startsWith('studio-runtime-check-'));await rm(cache,{recursive:true,force:true});
  if(previousCache===undefined)delete process.env.STUDIO_PREFLIGHT_CACHE_DIR;else process.env.STUDIO_PREFLIGHT_CACHE_DIR=previousCache;
 }finally{await db.end();}
}
