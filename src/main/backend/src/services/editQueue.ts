import {z} from 'zod';
import type {PoolConnection} from 'mysql2/promise';
import {db,rows,transaction,Problem} from '../config/db';
import {archiveRevision} from './revisions';
import {validate} from './validate';
import {fingerprint} from './artifacts';
import {checkTargetScenes} from './timelineScope';
import {captureEditReviewBase} from './editReviewBase';
import type {Detail,TimelineState} from '../../../../shared/types';

export const timelineEditRequest=z.object({instruction:z.string().trim().min(1).max(10000),expectedRevision:z.number().int().positive(),caption:z.string(),selectedScene:z.string().optional(),targetScenes:z.array(z.string().min(1).max(100)).min(1).max(180).optional(),imageScenes:z.array(z.string().min(1).max(100)).min(1).max(180).optional()});
export async function queueTimelineEdit(d:Detail,input:z.infer<typeof timelineEditRequest>,timeline:TimelineState,cx:PoolConnection|typeof db=db){
 const request=timelineEditRequest.parse(input);
 if(d.published||d.output?.finalized)throw new Problem(409,'Bản này đã đăng hoặc không còn dữ liệu biên tập để sửa tiếp.');
 if(request.expectedRevision!==d.output?.id)throw new Problem(409,'Bản dựng đã thay đổi');
 timeline=validate(timeline,d);checkTargetScenes(timeline,request.targetScenes);
 if(request.targetScenes&&request.imageScenes?.some(id=>!request.targetScenes!.includes(id)))throw new Problem(400,'Cảnh sửa ảnh nằm ngoài phạm vi đã chọn');
 if(request.imageScenes&&(new Set(request.imageScenes).size!==request.imageScenes.length||request.imageScenes.some(id=>!timeline.tracks.visual.some(c=>c.scene===id&&c.tsx&&c.media&&d.sources.some(s=>!s.error&&(s.media===c.media||s.analysis?.pages?.some(p=>p.media===c.media)))))))throw new Problem(400,'Cảnh sửa ảnh cần có mã dựng và ảnh nguồn tương ứng');
 const run=crypto.randomUUID();
 const apply=async(connection:PoolConnection)=>{
  const [head]=await rows<any>('SELECT d.output,d.published,d.publishing,j.status,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[d.id],connection);
  if(!head||head.output?.id!==request.expectedRevision||head.published||head.publishing?.length||head.output.finalized||!['done','failed'].includes(head.status)||head.state.deleteCleanup)throw new Problem(409,'Bản dựng đã thay đổi, đang xử lý hoặc đang có lịch đăng');
  await archiveRevision(connection,d.id);
  const cut=head.state.currentcut;
  const reference=cut?.file&&cut.encodedHash&&fingerprint(cut.timeline)===fingerprint(timeline)?{file:cut.file,hash:cut.encodedHash}:undefined;
  const editreviewbase=captureEditReviewBase({...d,state:head.state});
  await connection.query("UPDATE jobs SET status='queued',progress=0,stage='Chờ n8n chỉnh sửa',error=NULL,state=? WHERE draft_id=?",[JSON.stringify({run,editreviewbase,request:{...request,timeline,reference,visualreview:head.state.visualreview,priorSourceReview:head.state.editqacache}}),d.id]);
 };
 if(cx===db)await transaction(apply);else await apply(cx as PoolConnection);
 return run;
}
