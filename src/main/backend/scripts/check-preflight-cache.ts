import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import '../src/config/db';
const scene='preflight-cache-'+crypto.randomUUID();
const previousCache=process.env.STUDIO_PREFLIGHT_CACHE_DIR,cache=await mkdtemp(path.join(tmpdir(),'studio-preflight-check-'));
process.env.STUDIO_PREFLIGHT_CACHE_DIR=cache;
let calls=0;
const sdk=await import('@remotion/renderer');
mock.module('@remotion/renderer',{exports:{...sdk,renderMedia:async()=>{throw Error('Unexpected MP4 render');},openBrowser:async()=>({close:async()=>{}}),selectComposition:async()=>({id:'fixture'}),renderStill:async(options:any)=>{
 calls++;assert.equal(options.inputProps.timeline.tracks.visual.length,1,'test the attributed scene in isolation');
}}});
mock.module('../src/services/render.ts',{exports:{rendererKey:async()=>scene,compositionBundle:async()=>'fixture'}});
const {preflightScenes}=await import('../src/services/preflight');
const t:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#000000',tracks:{
 visual:[{id:'v',scene,label:'fixture',start:60,duration:30,offset:0}],text:[{id:'text',scene,label:'text',start:0,duration:90,offset:0,text:'Approved'}],voice:[],music:[],
}};
try{
 await preflightScenes(t);const first=calls;assert.ok(first>0);
 assert.ok((await readdir(cache)).length>0,'the real preflight cache is confined to the owned test directory');
 await preflightScenes(t);assert.equal(calls,first);
 t.tracks.text[0].start=60;t.tracks.text[0].duration=30;
 await preflightScenes(t);assert.ok(calls>first,'a newly entering text layer cannot reuse proof for text already visible for 60 frames');
 const second=calls;
 t.tracks.visual.push({id:'later',scene,label:'later',start:90,duration:30,offset:0});
 await preflightScenes(t);assert.ok(calls>second,'a different full-composition duration changes runtime context');
 console.log('PASS repeated preflight reuses cache; text animation age and composition duration invalidate it; attributed scene is isolated. Renderer is a fixture for cache-contract testing.');
}finally{
 if(previousCache===undefined)delete process.env.STUDIO_PREFLIGHT_CACHE_DIR;else process.env.STUDIO_PREFLIGHT_CACHE_DIR=previousCache;
 assert.equal(path.dirname(path.resolve(cache)),path.resolve(tmpdir()));assert.ok(path.basename(cache).startsWith('studio-preflight-check-'));
 await rm(cache,{recursive:true,force:true});
}
