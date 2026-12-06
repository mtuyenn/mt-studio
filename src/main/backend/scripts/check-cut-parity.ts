import assert from 'node:assert/strict';
import {readFile,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import {exportVersion} from '../src/services/render';
import {compileScene} from '../src/services/sceneCode';
import {ffprobe,ffmpeg,run} from '../src/config/media';
import {db,storage} from '../src/config/db';
import {videoRenderCoordinator} from '../src/services/renderCoordinator';
import type {Version} from '../../../shared/types';
import {renderTestFixture} from './review-fixture';
const audio=path.join(storage,'voice','parity-'+crypto.randomUUID()+'.wav');
const tsx=`import {AbsoluteFill,useCurrentFrame} from 'remotion'; export default function Scene({cueFrame}){const f=useCurrentFrame();return <AbsoluteFill style={{background:'#112233'}}><div style={{position:'absolute',top:400,left:f*20,width:200,height:200,background:f>=cueFrame('hồ sơ',5)?'#ff0000':'#00ff00'}}/></AbsoluteFill>}`;
const v:Version={id:0,number:0,caption:'L4 scoped composition parity',approved:0,created:'',timeline:{format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:[{id:'v',scene:'scene-1',label:'parity',start:0,duration:15,offset:0,tsx,code:await compileScene(tsx),cues:[{word:'hồ',at:5,provenance:'native',granularity:'word'},{word:'sơ',at:8,provenance:'native',granularity:'word'}]}],text:[],music:[],voice:[{media:'/media/voice/'+path.basename(audio),text:'',label:'fixture',id:'voice',scene:'scene-1',start:0,duration:15,offset:0}]}}};
const fixture=await renderTestFixture();
try{
 await run(ffmpeg,['-y','-v','error','-f','lavfi','-i','sine=frequency=440:duration=0.5','-c:a','pcm_s16le',audio],{windowsHide:true});
 let sawWaiting=false;const sampler=setInterval(()=>{if(videoRenderCoordinator.snapshot().waiting.length)sawWaiting=true;},10);
 let rough:string,final:string;
 try{
  const [a,b]=await Promise.allSettled([exportVersion(v,'rough',undefined,fixture.owner),exportVersion(v,'final',undefined,fixture.owner)]);
  if(a.status==='rejected')throw a.reason;if(b.status==='rejected')throw b.reason;
  [rough,final]=[a.value,b.value];
 }finally{clearInterval(sampler);}
 assert.ok(sawWaiting,'simultaneous real rough/final exports must use the shared render queue');
 const probe=async(file:string)=>JSON.parse((await run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',file],{windowsHide:true})).stdout);
 const r=await probe(rough),f=await probe(final);for(const p of [r,f]){assert.equal(Number(p.streams.find((s:any)=>s.codec_type==='video').nb_frames),15);assert.ok(p.streams.some((s:any)=>s.codec_type==='audio'));}
 assert.equal(r.streams[0].width,360);assert.equal(f.streams[0].width,1080);
 const comparison=await run(ffmpeg,['-i',final,'-i',rough,'-filter_complex','[0:v]scale=360:640[a];[a][1:v]ssim','-an','-f','null','-'],{windowsHide:true});
 const ssim=Number(/All:([\d.]+)/.exec(comparison.stderr)?.[1]);assert.ok(ssim>.98,'rough/final frame alignment differs');
 const receipt=JSON.parse(await readFile(final+'.json','utf8'));
 const roughReceipt=JSON.parse(await readFile(rough+'.json','utf8'));
 assert.equal([receipt,roughReceipt].filter(r=>r.audioReused).length,1,'whichever export enters the FIFO second must reuse the shared PCM mix');
 assert.equal((await readdir(path.join(fixture.directory,'ranges'))).filter(f=>f.endsWith('.wav')).length,1,'both qualities must share one PCM artifact');
 const audioHash=async (file:string)=>(await run(ffmpeg,['-v','error','-i',file,'-map','0:a:0','-f','hash','-hash','sha256','-'],{windowsHide:true})).stdout.trim();
 assert.equal(await audioHash(rough),await audioHash(final),'decoded audio must match across both exports');
 console.log('PASS rough/final use the same 15 frame timeline and identical decoded audio; the second export reuses one shared PCM mix. SSIM',ssim);
}finally{try{await fixture.close();await rm(audio,{force:true});}finally{await db.end();}}
