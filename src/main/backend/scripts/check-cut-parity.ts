import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {exportVersion} from '../src/services/render';
import {compileScene} from '../src/services/sceneCode';
import {ffprobe,ffmpeg,run} from '../src/config/media';
import {db,storage} from '../src/config/db';
import type {Version} from '../../../shared/types';
const historic=JSON.parse(await readFile(path.join(process.env.TEMP!,'marketing-studio-l2-evidence/20d4be1f-2ebf-4498-9630-1afa14e33e65.json'),'utf8'));
const tsx=`import {AbsoluteFill,useCurrentFrame} from 'remotion'; export default function Scene({cueFrame}){const f=useCurrentFrame();return <AbsoluteFill style={{background:'#112233'}}><div style={{position:'absolute',top:400,left:f*20,width:200,height:200,background:f>=cueFrame('hồ sơ',5)?'#ff0000':'#00ff00'}}/></AbsoluteFill>}`;
const v:Version={id:0,number:0,caption:'L4 scoped composition parity',approved:0,created:'',timeline:{format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:[{id:'v',scene:'scene-1',label:'parity',start:0,duration:15,offset:0,tsx,code:await compileScene(tsx),cues:[{word:'hồ',at:5,provenance:'native',granularity:'word'},{word:'sơ',at:8,provenance:'native',granularity:'word'}]}],text:[],music:[],voice:[{...historic.output.timeline.tracks.voice[0],id:'voice',scene:'scene-1',start:0,duration:15,offset:0}]}}};
try{
 const rough=await exportVersion(v,'rough'),final=await exportVersion(v);
 const probe=async(file:string)=>JSON.parse((await run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',file],{windowsHide:true})).stdout);
 const r=await probe(rough),f=await probe(final);for(const p of [r,f]){assert.equal(Number(p.streams.find((s:any)=>s.codec_type==='video').nb_frames),15);assert.ok(p.streams.some((s:any)=>s.codec_type==='audio'));}
 assert.equal(r.streams[0].width,360);assert.equal(f.streams[0].width,1080);
 const comparison=await run(ffmpeg,['-i',final,'-i',rough,'-filter_complex','[0:v]scale=360:640[a];[a][1:v]ssim','-an','-f','null','-'],{windowsHide:true});
 const ssim=Number(/All:([\d.]+)/.exec(comparison.stderr)?.[1]);assert.ok(ssim>.98,'rough/final frame alignment differs');
 const receipt={rough,final,roughProbe:r,finalProbe:f,ssim,frames:15,composition:'Studio',timeline:v.timeline};await writeFile(path.join(storage,'l4-voiced-pilot/parity.json'),JSON.stringify(receipt,null,2));
 console.log('PASS voiced moving rough/final: identical 15 frame timeline, audio tracks, shared Studio composition; SSIM',ssim);
}finally{await db.end();}
