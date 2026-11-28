import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {db,storage} from '../src/config/db';
import {mock} from 'node:test';
const sdk=await import('@remotion/renderer');const renderCalls:{codec:string;frameRange:unknown;reportedFrames:number}[]=[];
mock.module('@remotion/renderer',{exports:{...sdk,renderMedia:async(options:any)=>{const item={codec:options.codec,frameRange:options.frameRange,reportedFrames:0};renderCalls.push(item);return sdk.renderMedia({...options,onProgress:(progress:any)=>{item.reportedFrames=Math.max(item.reportedFrames,progress.renderedFrames||0);options.onProgress?.(progress);}});}}});
const {exportVersion,contactSheet}=await import('../src/services/render');
import {compileScene} from '../src/services/sceneCode';
import type {Version} from '../../../shared/types';

const dir=path.join(storage,'l4-voiced-pilot/rework');await mkdir(dir,{recursive:true});
const fixtureScope=crypto.randomUUID();
const scene=(color:string)=>`import {AbsoluteFill,useCurrentFrame} from 'remotion';export default function Scene(){const f=useCurrentFrame();return <AbsoluteFill data-render-scope='${fixtureScope}' style={{background:'${color}'}}><div style={{position:'absolute',top:200,left:80+f*4,width:160,height:160,background:'#ffffff'}}/></AbsoluteFill>}`;
const timeline:Version['timeline']={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#111522',tracks:{visual:[],voice:[],music:[],text:[]}};
for(let i=0;i<3;i++){const tsx=scene(['#993333','#339933','#333399'][i]);timeline.tracks.visual.push({id:'v'+i,scene:'scene-'+(i+1),label:'scoped range check',start:i*8,duration:8,offset:0,tsx,code:await compileScene(tsx)});}
try{
 const saved=JSON.parse(await readFile(path.join(storage,'l4-voiced-pilot/source-qa-false-pass.json'),'utf8'));timeline.tracks.voice=[{...saved.detail.state.timeline.tracks.voice[0],id:'range-voice',start:0,duration:24,offset:0}];
 const version:Version={id:0,number:0,approved:0,caption:'scoped rework',created:'',timeline};
 const before=await exportVersion(version,'rough');
 const cutAt=renderCalls.length;
 const changed=structuredClone(version),tsx=scene('#997722');changed.timeline.tracks.visual[1].tsx=tsx;changed.timeline.tracks.visual[1].code=await compileScene(tsx);
 const after=await exportVersion(changed,'rough');
 const freshRanges=renderCalls.slice(cutAt).filter(c=>c.codec==='h264');assert.deepEqual(freshRanges.map(c=>c.frameRange),[[8,15]],'actual renderer must not receive scene 1 or 3 frame ranges after local repair');
 const manifest=JSON.parse(await readFile(after+'.json','utf8').catch(()=>'{"ranges":[]}'));
 assert.equal(manifest.ranges.length,3,'rough cut must retain a range reuse receipt');
 assert.equal(manifest.ranges[2].reused,true,'unchanged scene 3 must reuse rendered work');
 assert.equal(manifest.ranges[1].reused,false,'changed outgoing scene 2 must render');
 const first=JSON.parse(await readFile(before+'.json','utf8'));
 assert.equal(manifest.ranges[2].hash,first.ranges[2].hash);assert.equal(manifest.ranges[2].file,first.ranges[2].file);
 const evidence=await contactSheet(changed.timeline,after);assert.ok(evidence.shots.some(s=>s.frame===15));assert.ok(evidence.shots.some(s=>s.frame===16));
 const unsafe=structuredClone(version),dynamic="import {AbsoluteFill} from 'remotion';export default function Scene(){const clock=Date.now();return <AbsoluteFill style={{background:'#112233',opacity:clock>0?1:0}}/>}";unsafe.timeline.tracks.visual[2].tsx=dynamic;unsafe.timeline.tracks.visual[2].code=await compileScene(dynamic);
 const fallbackFile=await exportVersion(unsafe,'rough'),fallback=JSON.parse(await readFile(fallbackFile+'.json','utf8'));assert.deepEqual(fallback.ranges,[]);assert.ok(fallback.fallback,'unknown environment inputs cannot reuse rendered ranges');
 await writeFile(path.join(dir,'ranges.json'),JSON.stringify({before,after,renderCalls,afterRepairCalls:freshRanges,initial:first,repaired:manifest,fallback:{file:fallbackFile,receipt:fallback},boundary:evidence.shots.filter(s=>s.frame===15||s.frame===16)},null,2));
 console.log('PASS scene-2 outgoing repair reuses scene-3 rendered range and rechecks encoded frames 15/16');
}finally{await db.end();}
