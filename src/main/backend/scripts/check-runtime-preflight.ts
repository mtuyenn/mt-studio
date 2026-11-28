import assert from 'node:assert/strict';
import {transform} from 'esbuild';
import {preflightScenes} from '../src/services/preflight';
import {RangeRenderError} from '../src/services/renderRanges';
import {db} from '../src/config/db';
const t:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#000000',tracks:{visual:[],voice:[],music:[],text:[]}};
const bad='import {Reveal} from "@studio/video";export default function Scene(){return <Reveal from="bottom">Test</Reveal>}';
try{
 const clip={id:'runtime-regression',scene:'runtime-regression',start:0,duration:8,offset:0,label:'Test',code:(await transform(bad,{loader:'tsx',jsx:'automatic',format:'cjs'})).code};
 t.tracks.visual=[clip];
 await assert.rejects(preflightScenes(t),(e:any)=>e instanceof RangeRenderError&&e.scenes[0]===clip.scene&&/inputRange/.test(e.message));
 clip.code=(await transform(bad.replace('from="bottom"','from={0}'),{loader:'tsx',jsx:'automatic',format:'cjs'})).code;
 await preflightScenes(t);
 await preflightScenes(t);
 console.log('PASS actual Remotion preflight catches invalid Reveal before MP4, retains scene attribution, accepts valid numeric timing and cached repeat.');
}finally{await db.end();}
