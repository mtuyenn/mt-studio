import assert from 'node:assert/strict';
import {copyFile,readFile,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {renderMedia,selectComposition} from '@remotion/renderer';
import {resolveCue} from '../../../shared/narration';
import type {TimelineState} from '../../../shared/types';
import {compositionBundle} from '../src/services/render';
import {compileScene} from '../src/services/sceneCode';
import {soundClips} from '../src/services/audio';
import {origin,storage,db} from '../src/config/db';
import {ffmpeg,ffprobe,run} from '../src/config/media';
const root=path.join(storage,'l4-voiced-pilot/timing');
const {file,result}=JSON.parse(await readFile(path.join(root,'normal-result.json'),'utf8'));
const phrase='Đến hết ngày 30/6/2028',cue=resolveCue(result.cues,phrase)!;
assert.equal(cue.provenance,'verified-anchor');assert.equal(cue.granularity,'utterance');
const start=17,frame=start+cue.at;
const tsx=`import {AbsoluteFill,useCurrentFrame} from 'remotion'; export default function Scene({cueFrame}){const f=useCurrentFrame();return <AbsoluteFill style={{background:f>=cueFrame('${phrase}',0)?'#ff0000':'#00ff00'}}><div style={{color:'white',fontSize:70,margin:120}}>${phrase}</div></AbsoluteFill>}`;
try{
 // Use the existing supported /media/voice static route, with a scoped name.
 const renderWav=path.join(storage,'voice','l4-timing-'+result.audioHash+'.wav');
 try{await copyFile(file,renderWav,constants.COPYFILE_EXCL);}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
 assert.equal(createHash('sha256').update(await readFile(renderWav)).digest('hex'),result.audioHash);
 const fx=await soundClips({line:result.spoken,source:null,sounds:[{effect:'click',word:phrase,at:0}]},start,result.frames,result.cues);
 assert.equal(fx[0].start,frame);assert.equal(fx[0].cueTiming?.audioHash,result.audioHash);
 assert.deepEqual(fx[0].cueTiming?.anchor,cue.anchor);
 const t:TimelineState={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:[{id:'anchor-visual',scene:'anchor-check',label:'L4 scoped anchor',start,duration:result.frames,offset:0,tsx,code:await compileScene(tsx),cues:result.cues}],text:[],music:fx,voice:[{id:'anchor-voice',scene:'anchor-check',label:'L4 scoped local WAV',start,duration:result.frames,offset:0,media:'/media/voice/'+path.basename(renderWav)} ]}};
 const serveUrl=await compositionBundle(),inputProps={timeline:t,api:origin};
 const composition=await selectComposition({serveUrl,id:'Studio',inputProps});
 const encoded=path.join(root,'anchor-window.mp4');
 await renderMedia({serveUrl,inputProps,composition,codec:'h264',audioCodec:'aac',outputLocation:encoded,scale:1/3,crf:18,frameRange:[frame-1,frame+1],concurrency:2});
 const colors=[];
 for(let i=0;i<3;i++){
  const decoded=await run(ffmpeg,['-v','error','-i',encoded,'-vf',`select=eq(n\\,${i}),crop=2:2:0:0,scale=1:1`,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{windowsHide:true,encoding:'buffer'});
  const rgb=[...decoded.stdout];colors.push(rgb);
  if(i===0)assert.ok(rgb[1]>200&&rgb[0]<35,'encoded frame before cue is green');else assert.ok(rgb[0]>200&&rgb[1]<35,'encoded cue/current frame is red');
 }
 const probe=JSON.parse((await run(ffprobe,['-v','error','-show_streams','-of','json',encoded],{windowsHide:true})).stdout);
 assert.equal(probe.streams.find((s:any)=>s.codec_type==='video').nb_frames,'3');assert.ok(probe.streams.some((s:any)=>s.codec_type==='audio'));
  await writeFile(path.join(root,'frame-check.json'),JSON.stringify({phrase,cue,sceneStart:start,absoluteFrame:frame,sfx:fx[0],renderWav,encoded,frameRange:[frame-1,frame+1],decodedRGB:colors,probe,note:'Real Studio render of actual synthesized WAV and real catalog SFX; exact shared container boundary, not a lexical onset claim'},null,2));
 console.log('PASS actual WAV + encoded Studio scene reveal + SFX use shared trustworthy utterance-container frame',frame);
}finally{await db.end();}
