import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {renderStill,selectComposition} from '@remotion/renderer';
import {compositionBundle} from '../src/services/render';
import {compileScene,patchScene} from '../src/services/sceneCode';
import {motionDirection} from '../src/services/agents/motionDirection';
import {db,origin} from '../src/config/db';
import type {TimelineState} from '../../../shared/types';

const source=`import {AbsoluteFill,interpolate,useCurrentFrame} from 'remotion';
import {Highlight,Circle} from '@remotion/rough-notation';
import {measureText} from '@remotion/layout-utils';
import {getLength} from '@remotion/paths';
import {TransitionSeries,linearTiming} from '@remotion/transitions';
import {wipe} from '@remotion/transitions/wipe';
export default function Scene(){const f=useCurrentFrame();const width=measureText({text:'Một trang sách',fontFamily:'Be Vietnam Pro',fontSize:90}).width;const length=getLength('M0 0 L200 0');return <TransitionSeries>
<TransitionSeries.Sequence durationInFrames={68}><AbsoluteFill style={{background:'#f8f2e7',padding:120,justifyContent:'center'}}><div style={{fontSize:90,width:width+60}}><Highlight color="#cc4422" progress={interpolate(f,[0,30],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}>Một trang sách</Highlight></div><svg width="300" height="40"><path d="M0 20 L200 20" stroke="black" strokeWidth="8" strokeDasharray={length} strokeDashoffset={0}/></svg></AbsoluteFill></TransitionSeries.Sequence>
<TransitionSeries.Transition presentation={wipe()} timing={linearTiming({durationInFrames:8})}/>
<TransitionSeries.Sequence durationInFrames={60}><AbsoluteFill style={{background:'#f8f2e7',padding:120,justifyContent:'center',fontSize:90}}><Circle color="#cc4422" progress={1}>Chậm một nhịp</Circle></AbsoluteFill></TransitionSeries.Sequence>
</TransitionSeries>}`;
try{
 await motionDirection();
 const patched=patchScene(source,[{search:'color="#cc4422" progress={interpolate',replace:'color="#2255cc" progress={interpolate'}]);
 assert.throws(()=>patchScene(source,[{search:'not-in-source',replace:''}]));
 assert.throws(()=>patchScene(source,[{search:'AbsoluteFill',replace:''}]));
 const timeline:TimelineState={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#f8f2e7',tracks:{visual:[{id:'tools',scene:'scene-1',label:'Tools',start:0,duration:120,offset:0,tsx:source,code:await compileScene(source)}],text:[],voice:[],music:[]}};
 const serveUrl=await compositionBundle();const inputProps={timeline,api:origin};const composition=await selectComposition({serveUrl,id:'Studio',inputProps});
 const original=await renderStill({serveUrl,composition,inputProps,frame:45,scale:1/3});
 timeline.tracks.visual[0].code=await compileScene(patched);
 const changedComposition=await selectComposition({serveUrl,id:'Studio',inputProps});
 const changed=await renderStill({serveUrl,composition:changedComposition,inputProps,frame:45,scale:1/3});
 const later=await renderStill({serveUrl,composition:changedComposition,inputProps,frame:90,scale:1/3});
 assert.ok(original.buffer&&changed.buffer&&later.buffer);
 await writeFile('../../../target/scene-tools-before.png',original.buffer);await writeFile('../../../target/scene-tools-after.png',changed.buffer);await writeFile('../../../target/scene-tools-later.png',later.buffer);
 assert.ok(!original.buffer.equals(changed.buffer),'A targeted color patch did not change rendered pixels');
 assert.ok(!changed.buffer.equals(later.buffer),'Transition did not reach the next panel');
 console.log('PASS actual frame renders: Remotion annotation, text measurement, paths, wipe transition and targeted source patch; all direction files loaded');
}finally{await db.end();}
