import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {compileScene} from '../src/services/sceneCode';
import {compositionBundle} from '../src/services/render';
import {origin} from '../src/config/db';
import type {TimelineState} from '../../../shared/types';

// Exercise the generated scene's normal @studio/video imports. On the cue, the
// red lid lifts off the blue cylinder. Scrubbing backwards must reproduce frame 0.
const source = `import {Mechanism3D,traceStateAtFrame} from '@studio/video';
export default function Scene({frame}){
 const y=traceStateAtFrame([{at:0,state:0.5},{at:5,state:1.8}],frame);
 return <Mechanism3D width={360} height={480} viewHeight={5} parts={[
  {shape:'cylinder',size:[2,1,2],at:[0,-0.15,0],color:'#187bdb'},
  {shape:'box',size:[2.1,0.2,2.1],at:[0,y,0],color:'#e53522'}
 ]}/>;
}`;
const code = await compileScene(source);
const timeline: TimelineState = {format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#101820',
 tracks:{visual:[{id:'model',scene:'model',label:'model',start:0,offset:0,duration:10,tsx:source,code}],text:[],voice:[],music:[]}};
const serveUrl = await compositionBundle();
const browser = await openBrowser('chrome');
try {
 const inputProps = {timeline, api:origin};
 const composition = await selectComposition({serveUrl,id:'Studio',inputProps,puppeteerInstance:browser});
 const capture = async(frame:number) => {
  const {buffer} = await renderStill({serveUrl,composition,inputProps,frame,imageFormat:'png',scale:.5,output:null,puppeteerInstance:browser});
  assert.ok(buffer);
  return buffer;
 };
 const assembled = await capture(4), separated = await capture(5);
 const inspect = (image: Buffer): {redY:number; blueBottom:number} => {
  const analysis = spawnSync(process.env.PYTHON || 'python', ['-c', `
from PIL import Image
import io,sys,json
im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB')
red=[]; blue=[]
for y in range(240):
 for r,g,b in list(im.crop((0,y,180,y+1)).getdata()):
  if r>80 and r>2*g and r>2*b: red.append(y)
  if b>80 and b>2*r and b>g: blue.append(y)
assert len(red)>150 and len(blue)>150
print(json.dumps(dict(redY=sum(red)/len(red),blueBottom=max(blue))))
`], {input:image,windowsHide:true});
  assert.equal(analysis.status,0,analysis.stderr.toString());
  return JSON.parse(analysis.stdout.toString());
 };
 const before = inspect(assembled), after = inspect(separated);
 assert.ok(before.redY-after.redY>30,'lid must rise on the cue');
 assert.equal(before.blueBottom,after.blueBottom,'base must retain its position');
 assert.deepEqual(await capture(0),assembled,'seeking back restores the assembled state');
 console.log('PASS rendered two distinct 3D parts, lifted the lid on the trace cue, held the base fixed and restored the initial frame.');
} finally {
 await browser.close({silent:true});
}
