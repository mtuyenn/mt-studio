import type {PoolConnection} from 'mysql2/promise';
import {db,rows,transaction,Problem} from '../config/db';
import type {Version} from '../../../../shared/types';
import type {Detail} from '../../../../shared/types';
import {validate} from './validate';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {storage} from '../config/db';

// Called under the draft/job row lock before any destructive replacement.
export async function archiveRevision(cx:PoolConnection,id:string){
 const [draft]=await rows<any>('SELECT format,output,export_path,skill_snapshot,channel_profile,voice FROM drafts WHERE id=?',[id],cx);
 if(!draft?.output||draft.format!=='video')return;
 const [[job],sources]=await Promise.all([
  rows<any>('SELECT plan,state,events FROM jobs WHERE draft_id=?',[id],cx),
  rows<any>('SELECT * FROM sources WHERE draft_id=? ORDER BY id',[id],cx),
 ]);
 await cx.query('INSERT IGNORE INTO draft_revisions(draft_id,revision,snapshot) VALUES (?,?,?)',[id,draft.output.id,JSON.stringify({...draft,...job,sources})]);
 // A revision can be snapshotted before its first MP4 exists. Attach that same
 // revision's later export without rewriting its immutable editable inputs.
 if(draft.export_path)await cx.query("UPDATE draft_revisions SET snapshot=JSON_SET(snapshot,'$.export_path',?) WHERE draft_id=? AND revision=? AND (JSON_EXTRACT(snapshot,'$.export_path') IS NULL OR JSON_TYPE(snapshot->'$.export_path')='NULL')",[draft.export_path,id,draft.output.id]);
}
export const revisionHistory=(id:string)=>rows<{revision:number;created:string}>("SELECT revision,created FROM draft_revisions WHERE draft_id=? ORDER BY revision DESC",[id]);
export async function restoreRevision(id:string,revision:number,expectedRevision:number){
 return transaction(async cx=>{
  const [head]=await rows<any>('SELECT d.output,d.format,d.channel,d.published,d.publishing,j.status,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[id],cx);
  if(!head||head.output?.id!==expectedRevision)throw new Problem(409,'Bản dựng đã thay đổi');
  if(head.published||head.publishing?.length||['queued','running'].includes(head.status)||head.state.deleteCleanup)throw new Problem(409,'Chờ xử lý/lịch đăng kết thúc trước khi khôi phục');
  const [saved]=await rows<{snapshot:any}>('SELECT snapshot FROM draft_revisions WHERE draft_id=? AND revision=?',[id,revision],cx);
  if(!saved||saved.snapshot.output.finalized)throw new Problem(409,'Phiên bản này không có dữ liệu biên tập để khôi phục');
  const s=saved.snapshot;
  validate(s.output.timeline,{format:head.format,channel:head.channel} as Detail);
  for(const source of s.sources)if(source.media){const file=source.media.startsWith('/media/')?path.resolve(storage,source.media.slice(7)):'';if(!file.startsWith(path.resolve(storage)+path.sep)||!existsSync(file))throw new Problem(409,'Phiên bản cũ thiếu tư liệu gốc; chưa thay đổi bản hiện tại');}
  await archiveRevision(cx,id);
  const output:Version={...s.output,id:Math.max(Date.now(),head.output.id+1),number:head.output.number+1,approved:0,created:new Date().toISOString()};
  delete (output as any).approved_at;
  await cx.query('UPDATE drafts SET output=?,export_path=?,skill_snapshot=?,channel_profile=?,voice=? WHERE id=?',[JSON.stringify(output),s.export_path,JSON.stringify(s.skill_snapshot),JSON.stringify(s.channel_profile),s.voice,id]);
  await cx.query('DELETE FROM sources WHERE draft_id=?',[id]);
  for(const source of s.sources)await cx.query('INSERT INTO sources(id,draft_id,kind,label,media,extracted,analysis,error) VALUES (?,?,?,?,?,?,?,?)',[source.id,id,source.kind,source.label,source.media,source.extracted,source.analysis?JSON.stringify(source.analysis):null,source.error]);
  await cx.query("UPDATE jobs SET status='done',progress=100,stage='Đã khôi phục thành bản mới, cần duyệt lại',error=NULL,plan=?,state=?,events=? WHERE draft_id=?",[s.plan?JSON.stringify(s.plan):null,JSON.stringify({...s.state,run:crypto.randomUUID(),request:undefined,deleteCleanup:undefined,dispatchrun:undefined}),JSON.stringify(s.events||[]),id]);
  return output;
 });
}
