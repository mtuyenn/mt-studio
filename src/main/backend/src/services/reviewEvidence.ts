import {frameSelection} from './frameSelection';
import {citedReviewFrames} from './reviewFrames';
import {realpath,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {storage,Problem} from '../config/db';
import {fileIdentity,fingerprint} from './artifacts';
import {ffmpeg,run} from '../config/media';
import {visualReviewVersion,type TimelineState} from '../../../../shared/types';
export async function evidenceFileIdentity(file:string){
 const root=await realpath(storage),resolved=await realpath(file);
 const normalize=(s:string)=>process.platform==='win32'?s.toLowerCase():s;
 if(!normalize(resolved).startsWith(normalize(root+path.sep)))throw new Problem(409,'Review artifact is outside storage');
 return fileIdentity(resolved);
}
export async function captureEvidence(packet:string,images:string[],shots:{file:string;frame:number;scene:string}[],renderManifest:string,additional:string[]=[]){
 const files=[...new Set([packet,renderManifest,...additional,...images,...shots.map(s=>s.file)])];
 return {files:await Promise.all(files.map(async file=>({file,hash:await evidenceFileIdentity(file)}))),images,shots:shots.map(({file,frame,scene})=>({file,frame,scene}))};
}
export function receiptHash(receipt:any){const {receiptHash:ignored,...body}=receipt;return fingerprint(body);}
export async function assertReceipt(receipt:any,key:string){
 if(receipt?.version!==visualReviewVersion||receipt.key!==key||!receipt.encodedHash||!receipt.evidence?.files?.length||receipt.receiptHash!==receiptHash(receipt))throw new Problem(409,'Stale review receipt: candidate or consumed evidence binding changed');
 try{
  if(await evidenceFileIdentity(receipt.file)!==receipt.encodedHash)throw Error('encoded candidate bytes changed');
  for(const item of receipt.evidence.files)if(await evidenceFileIdentity(item.file)!==item.hash)throw Error('review evidence bytes changed');
  const packet=JSON.parse(await readFile(receipt.packet,'utf8'));if(packet.key!==key||packet.encodedHash!==receipt.encodedHash||packet.render?.origin!==receipt.origin)throw Error('packet belongs to different candidate or render origin');
  if(fingerprint(receipt.evidence.shots)!==fingerprint(receipt.shots.map(({file,frame,scene}:any)=>({file,frame,scene}))))throw Error('neighbor frame metadata changed');
 }catch(e){throw new Problem(409,'Stale review evidence: '+(e as Error).message);}
}

// Times explicitly named in an edit refer to the reference timeline. Match the
// surviving scene and local frame so an earlier cut can move the passage.
export function editReviewFrames(instruction:string,reference:TimelineState,current:TimelineState){
 const frames=new Set<number>();
 const times:number[]=[];
 for(const match of instruction.matchAll(/(?<![\d:])(?:(\d+):)?(\d+):([0-5]\d(?:[.,]\d+)?)(?![\d:])/g)){
  times.push(Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3].replace(',','.')));
 }
 for(const match of instruction.matchAll(/(?:giây\s+(?:thứ\s+)?(\d+(?:[.,]\d+)?)|(?:ở|tại|lúc|đoạn|at)\s+(\d+(?:[.,]\d+)?)\s*(?:giây|seconds?|s)\b)/giu)){
  times.push(Number((match[1]??match[2]).replace(',','.')));
 }
 for(const frame of citedReviewFrames(instruction))times.push(frame/reference.fps);
 for(const seconds of times){
  const at=Math.round(seconds*reference.fps);
  for(const before of reference.tracks.visual.filter(c=>c.start<=at&&at<c.start+c.duration)){
   const clip=current.tracks.visual.find(c=>c.scene===before.scene);
   if(clip)frames.add(clip.start+Math.min(clip.duration-1,at-before.start));
  }
 }
 return [...frames];
}

type FrameSample={frame:number;scene:string;label:string;file:string};

/** Give the critic legible individual pictures for requested times and the closing handoff. */
export async function focusPictures(t:TimelineState,file:string,dir:string,focus:number[],samples:FrameSample[]){
 const frames=[...new Set(focus)].filter(frame=>t.tracks.visual.some(c=>c.start<=frame&&frame<c.start+c.duration)).sort((a,b)=>a-b);
 const cached=new Map(samples.map(sample=>[sample.frame,sample]));
 const missing=frames.filter(frame=>!cached.has(frame));
 if(missing.length){
  const select=path.join(dir,'focus-select.ffilter');await writeFile(select,'select='+frameSelection(missing));
  await run(ffmpeg,['-y','-loglevel','error','-i',file,'-filter_script:v',select,'-fps_mode','vfr','-start_number','0',path.join(dir,'focus-'+missing[0]+'-%05d.png')],{windowsHide:true,timeout:120000});
  missing.forEach((frame,i)=>{
   const scene=t.tracks.visual.find(c=>c.start<=frame&&frame<c.start+c.duration)!;
   cached.set(frame,{frame,scene:scene.scene,label:(frame/t.fps).toFixed(2)+'s',file:path.join(dir,'focus-'+missing[0]+'-'+String(i).padStart(5,'0')+'.png')});
  });
 }
 return frames.map(frame=>cached.get(frame)!);
}
