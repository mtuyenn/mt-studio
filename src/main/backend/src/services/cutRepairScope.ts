import path from 'node:path';
import {readFile} from 'node:fs/promises';
import type {Detail,TimelineState} from '../../../../shared/types';
import {ffmpeg,run} from '../config/media';
import {fingerprint} from './artifacts';
import {assertReceipt,receiptHash} from './reviewEvidence';
import {initialEditScope,type CutScope} from './editReviewBase';
import {reviewReuseContext} from './reviewReuseContext';
import {mediaIdentity} from './artifacts';

type Slot={scene:string;start:number;duration:number};
type Scope={slots:Slot[];targets:string[];caption:boolean};
function sceneInputs(t:TimelineState,slot:Slot){
 return (['visual','text','voice','music'] as const).map(track=>t.tracks[track].filter(c=>c.start<slot.start+slot.duration&&c.start+c.duration>slot.start)
  .map(({id:_id,label:_label,...c})=>({...c,start:Math.max(0,c.start-slot.start),offset:track==='music'&&!c.sfx?c.offset:c.offset+Math.max(0,slot.start-c.start),
   duration:Math.min(slot.start+slot.duration,c.start+c.duration)-Math.max(slot.start,c.start)})));
}

/** Called while the preceding candidate and its repair binding still own the job lock. */
export function bindCutScope(d:Detail,round:any,next:TimelineState,caption:string){
 const base:TimelineState=d.state.timeline,issues=round.findings.issues.filter((i:any)=>i.blocking);
 if(!issues.length||issues.some((i:any)=>i.scope==='whole-cut')||
  fingerprint({...base,tracks:undefined})!==fingerprint({...next,tracks:undefined}))return;
 const slots=base.tracks.visual.map(({scene,start,duration})=>({scene,start,duration}));
 if(new Set(slots.map(s=>s.scene)).size!==slots.length||slots.length!==next.tracks.visual.length||
  slots.some((s,i)=>s.scene!==next.tracks.visual[i].scene))return;
 const targets=new Set<string>();
 for(const issue of issues){
  if(issue.scope==='caption')continue;
  if(!slots[issue.scene-1])return;
  targets.add(slots[issue.scene-1].scene);
 }
 for(const [i,slot] of slots.entries()){
  const after=next.tracks.visual[i];
  if(!targets.has(slot.scene)&&fingerprint(sceneInputs(base,slot))!==fingerprint(sceneInputs(next,after)))targets.add(slot.scene);
 }
 const scope:Scope={slots,targets:[...targets],caption:issues.some((i:any)=>i.scope==='caption')||caption!==(d.state.caption??d.state.request?.caption??d.plan?.caption)};
 round.cutScope=scope;
 round.cutScopeHash=fingerprint([round.input,round.findings.receiptHash,round.assemblyKey,scope]);
}

async function decodedHashes(file:string){
 const result=await run(ffmpeg,['-v','error','-i',file,'-map','0:v:0','-an','-f','framehash','-hash','sha256','-'],
  {windowsHide:true,timeout:120000,maxBuffer:32*1024*1024});
 return result.stdout.split(/\r?\n/).filter(line=>/^0\s*,/.test(line)).map(line=>line.split(',').at(-1)!.trim());
}
function sceneRanges(manifest:any,slot:Slot){
 return (manifest.ranges||[]).filter((r:any)=>r.start<slot.start+slot.duration&&r.end>=slot.start)
  .map((r:any)=>[r.start-slot.start,r.end-slot.start,r.hash]);
}

export async function scopedCut(d:Detail,t:TimelineState,key:string,file:string,render:any){
 const round=d.state.repairs?.rounds?.at(-1);
 let prior:any,scope:CutScope|undefined,initial=false;
 if(round?.status==='assembled'&&round.assemblyKey===key&&round.cutScope){
  prior=round.findings;scope=round.cutScope;
  if(round.cutScopeHash!==fingerprint([round.input,prior.receiptHash,key,scope]))throw Error('Repair review scope changed after assembly');
 }else if(d.state.request?.targetScenes?.length&&d.state.editreviewbase){
  const base=d.state.editreviewbase;
  if(base.review?.reuseContext!==await reviewReuseContext(d))return;
  scope=initialEditScope(base,t,d.state.caption??d.plan?.caption??'',d.state.request.targetScenes);
  if(!scope||!base.review.mediaSnapshot)return;
  const media=await mediaIdentity(t);
  if(base.review.mediaSnapshot.some((old:{media:string;hash:string})=>media.some(now=>now.media===old.media&&now.hash!==old.hash)))return;
  prior=base.review;initial=true;
 }
 if(!scope||!prior?.sourceReviewPerformed||prior.origin!=='rendered')return;
 try{await assertReceipt(prior,initial?prior.key:round.input);}catch(error){if(initial)return;throw error;}
 const previousReceipt=path.join(prior.dir,'review.json'),saved=JSON.parse(await readFile(previousReceipt,'utf8'));
 if(saved.receiptHash!==prior.receiptHash||receiptHash(saved)!==prior.receiptHash){if(initial)return;throw Error('Prior review changed before scoped recheck');}
 const packet=JSON.parse(await readFile(prior.packet,'utf8')),targets=new Set(scope.targets);
 const delta=new Map<string,number>();
 let decoded:[string[],string[]]|undefined;
 for(const [i,old] of scope.slots.entries()){
  const clip=t.tracks.visual[i];
  delta.set(clip.scene,clip.start-old.start);
  if(targets.has(clip.scene))continue;
  const before=sceneRanges(packet.render,old),after=sceneRanges(render,clip);
  if(file===prior.file||before.length&&fingerprint(before)===fingerprint(after))continue;
  // A changed duration can move a later scene without changing its pictures.
  // Compare the decoded pixels before charging for independent visual review.
  if(old.duration!==clip.duration){targets.add(clip.scene);continue;}
  decoded??=await Promise.all([decodedHashes(prior.file),decodedHashes(file)]);
  const oldFrames=decoded[0].slice(old.start,old.start+old.duration);
  if(oldFrames.length!==old.duration||!oldFrames.every((hash,n)=>hash===decoded![1][clip.start+n]))targets.add(clip.scene);
 }
 const sceneNumbers=new Set(t.tracks.visual.flatMap((c,i)=>targets.has(c.scene)?[i+1]:[]));
 return {targets,sceneNumbers,delta,slots:scope.slots,caption:scope.caption,prior,files:[previousReceipt,prior.packet]};
}
