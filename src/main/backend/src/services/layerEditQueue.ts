import {z} from 'zod';
import {rows,transaction,Problem} from '../config/db';
import {detail} from '../models/studio';
import {activity,writeJob} from './activity';
import {editLayer,layerRequest} from './layerEdit';
import {validate,validateLayer} from './validate';
import {fingerprint} from './artifacts';
import {changeClip} from '../../../../shared/edit';
import {layerVoiceRoom} from '../../../../shared/layerEdit';
import {preflightScenes} from './preflight';
import type {Detail,TimelineState} from '../../../../shared/types';

export const queuedLayerRequest=layerRequest.extend({requestId:z.string().uuid(),timeline:z.unknown(),caption:z.string().max(20000)});
export async function queueLayerEdit(id:string,input:unknown){
 const parsed=queuedLayerRequest.parse(input),d=await detail(id);
 const timeline=validate(parsed.timeline as TimelineState,d),clip=validateLayer(parsed.track,parsed.clip);
 const target=timeline.tracks[parsed.track].find(c=>c.id===clip.id);
 if(!target||fingerprint(target)!==fingerprint(clip))throw new Problem(409,'Lớp cần sửa không khớp bản dựng gửi lên');
 const request={...parsed,timeline,clip,...(parsed.track==='voice'?{availableFrames:Math.min(parsed.availableFrames??18000,layerVoiceRoom(timeline,clip))}:{})};
 await transaction(async cx=>{
  const [head]=await rows<any>('SELECT d.output,d.published,d.publishing,j.status,j.stage,j.progress,j.error,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[id],cx);
  const existing=head?.state.layeredit;
  if(existing?.request.requestId===request.requestId){
   if(fingerprint(existing.request)!==fingerprint(request))throw new Problem(409,'Mã yêu cầu đã được dùng cho nội dung khác');
   return;
  }
  if(!head||head.output?.id!==request.expectedRevision||head.published||head.publishing?.length||head.output?.finalized||!['done','failed'].includes(head.status)||head.state.deleteCleanup)throw new Problem(409,'Bản dựng đã thay đổi, đang xử lý hoặc đang có lịch đăng');
  const previous={status:head.status,stage:head.stage,progress:head.progress,error:head.error,stopreason:head.state.stopreason??null};
  const work={request,status:'queued',previous};
  await cx.query("UPDATE jobs SET status='queued',stage='Chờ sửa riêng lớp',progress=0,error=NULL,state=JSON_SET(state,'$.run',?,'$.layeredit',CAST(? AS JSON),'$.dispatchrecoveries',0) WHERE draft_id=?",[crypto.randomUUID(),JSON.stringify(work),id]);
 });
 return detail(id);
}

export async function runLayerEdit(d:Detail){
 const work=d.state.layeredit;
 if(!work||!['queued','running'].includes(work.status))throw new Problem(409,'Không có yêu cầu sửa lớp đang chờ');
 if(d.output?.id!==work.request.expectedRevision)throw new Problem(409,'Phiên bản đã đổi trước khi sửa lớp');
 // Persist the result before ending the job. Replaying a delivered task or
 // resuming after a disconnected HTTP response must never call AI again.
 let result=work.result;
 if(!result){
  result=await editLayer(d,work.request,{proposal:work.proposal,saveProposal:proposal=>writeJob(d.id,"state=JSON_SET(state,'$.layeredit.proposal',CAST(? AS JSON))",[JSON.stringify(proposal)])});
  const preview=validate(changeClip(work.request.timeline,result.track,result.clipId,result.patch),d);
  if(result.patch.code!==undefined)await activity('Đang chạy thử lớp '+work.request.clip.label,80,()=>preflightScenes(preview,new Set([result.clipId])));
  await activity('Đang kiểm tra và lưu kết quả lớp '+work.request.clip.label,90,async()=>{
   await writeJob(d.id,"state=JSON_SET(state,'$.layeredit.result',CAST(? AS JSON))",[JSON.stringify(result)]);
  });
 }
 const previous=work.previous;
 await writeJob(d.id,"status=?,stage=?,progress=?,error=?,state=JSON_SET(state,'$.layeredit.status','done','$.layeredit.finished',?,'$.stopreason',CAST(? AS JSON))",[previous.status,previous.stage,previous.progress,previous.error,Date.now(),JSON.stringify(previous.stopreason)]);
 return {done:true};
}
