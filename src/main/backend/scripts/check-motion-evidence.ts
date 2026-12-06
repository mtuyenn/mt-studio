import assert from 'node:assert/strict';import {mkdtemp,rm,readFile} from 'node:fs/promises';import path from 'node:path';
import {storage,db} from '../src/config/db';import {ffmpeg,run} from '../src/config/media';import {motionEvidence,motionWindows} from '../src/services/motionEvidence';import {focusPictures,evidenceFileIdentity} from '../src/services/reviewEvidence';
const dir=await mkdtemp(path.join(storage,'runtime/motion-regression-'));
try{
 assert.ok(motionWindows(20,2,30).flat().every(f=>f>=20&&f<22));
 const file=path.join(dir,'fixture.mp4');
 await run(ffmpeg,['-y','-loglevel','error','-f','lavfi','-i','testsrc2=size=360x640:rate=30','-frames:v','90','-c:v','mpeg4',file],{windowsHide:true});
 const t:any={fps:30,tracks:{visual:[{scene:'first',start:0,duration:45},{scene:'second',start:45,duration:45}]}};
 const first=await focusPictures(t,file,dir,[1,2],[]);
 const before=await evidenceFileIdentity(first[0].file);
 const {repairStillPages}=await import('../src/services/motionEvidence');
 const pages=await repairStillPages(dir,first,true);
 assert.equal(pages.files.length,1);
 assert.deepEqual(pages.stills.map(s=>[s.frame,s.photoIndex,s.cell]),[[1,0,0],[2,0,1]]);
 const hash=async(file:string,filter:string)=>(await run(ffmpeg,['-v','error','-i',file,'-vf',filter+',format=rgb24','-f','hash','-hash','sha256','-'],{windowsHide:true})).stdout;
 for(const [cell,shot] of first.entries())assert.equal(await hash(shot.file,'null'),await hash(pages.files[0],'crop=360:640:'+cell*360+':0'));
 const result=await motionEvidence(t,file,dir,[]);
 assert.equal(result.strips.length,2);assert.ok(result.shots.length>20);
 assert.equal(await evidenceFileIdentity(first[0].file),before,'second extraction must not overwrite focus evidence');
 for(const strip of result.strips){assert.equal(strip.windows.length,3);assert.ok((await readFile(strip.file)).length>10000);assert.ok(strip.windows.every(w=>w.length===5&&w.every((f,i)=>i===0||f.frame>=w[i-1].frame)));}
 console.log('PASS ordered motion strips decode actual exported MP4, preserve exact frame metadata, bound short scenes and retain earlier focus evidence.');
}finally{
 const root=path.resolve(storage,'runtime')+path.sep;if(!path.resolve(dir).startsWith(root))throw Error('Unsafe cleanup');await rm(dir,{recursive:true,force:true});await db.end();
}
