import {writeJob} from '../services/activity';
import {archiveRevision} from '../services/revisions';
import {captureEditReviewBase} from '../services/editReviewBase';
import type {PoolConnection} from 'mysql2/promise';
import {rows,transaction,db,Problem} from '../config/db';
import {defaultVoice} from '../../../../shared/voices';
import {configureChannelProfile} from '../services/channelOutro';
import {customerChannelProfile} from '../services/customerProfile';
import {duration,defaultChannelProfile,type ChannelProfile,type Brand,type Draft,type Detail,type DraftStatus,type Format,type Channel,type Template,type Source,type Version,type TimelineState,type Plan,type Skill} from '../../../../shared/types';
export const defaultSettings:Brand={name:'',color:'#111522',tone:'',voice:defaultVoice,template:'auto',contact:'',preferred:'',avoid:'',logo:'',dictionary:{}};
export async function skills(){return rows<Skill>('SELECT * FROM skill ORDER BY created DESC');}
export async function getSkill(id:string,connection:PoolConnection|typeof db=db){const [s]=await rows<Skill>('SELECT * FROM skill WHERE id=?',[id],connection);if(!s)throw new Problem(404,'Không tìm thấy skill');return s;}
export async function putSkill(s:Skill){
 if(s.settings.referenceVideos!==undefined||s.settings.referenceGroups!==undefined)await (await import('../services/creative')).assignedReferences(s);
 await db.query('INSERT INTO skill(id,name,instructions,settings) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),instructions=VALUES(instructions),settings=VALUES(settings)',[s.id,s.name,s.instructions,JSON.stringify(s.settings)]);
}
export interface Input {kind:Source['kind'];label:string;media?:string;extracted?:string}
export async function createDraft(id:string,format:Format,channel:Channel,template:Template,inputs:Input[],topic:string|null=null,voiceId?:string,skillId?:string,channelProfile:ChannelProfile=defaultChannelProfile,connection?:PoolConnection){
 channelProfile=configureChannelProfile(await customerChannelProfile(channelProfile))!;
 const selectedSkill=skillId?await getSkill(skillId,connection):null;
 const insert=async(c:PoolConnection)=>{
  await c.query('INSERT INTO drafts(id,format,channel,template,topic,voice,skill_id,skill_snapshot,channel_profile) VALUES (?,?,?,?,?,?,?,?,?)',[id,format,channel,template,topic,voiceId||null,skillId||null,selectedSkill?JSON.stringify(selectedSkill):null,JSON.stringify(channelProfile)]);
  await c.query("INSERT INTO jobs(draft_id,state,events) VALUES (?,JSON_OBJECT('run',?),JSON_ARRAY())",[id,crypto.randomUUID()]);
  for(const s of inputs)await c.query('INSERT INTO sources(draft_id,kind,label,media,extracted) VALUES (?,?,?,?,?)',[id,s.kind,s.label,s.media||null,s.extracted||null]);
 };
 if(connection)await insert(connection);else await transaction(insert);
}
const summary='SELECT d.*,j.status,j.stage,j.progress,j.error FROM drafts d JOIN jobs j ON j.draft_id=d.id';
// Materialize only list fields BEFORE sorting. Otherwise MySQL's filesort can
// carry the entire output/timeline JSON just to extract caption and approved.
// The maximum unsigned LIMIT prevents derived-table merging; it truncates no
// captions or practical result set and preserves the original response/order.
export const listDrafts=()=>rows<Draft>(`SELECT d.id,d.format,d.channel,d.topic,d.created,j.status,j.stage,j.progress,j.error,d.published,d.title,d.approved FROM (SELECT id,format,channel,topic,created,published,JSON_UNQUOTE(JSON_EXTRACT(output,'$.caption')) title,JSON_EXTRACT(output,'$.approved') approved FROM drafts LIMIT 18446744073709551615) d JOIN jobs j ON j.draft_id=d.id ORDER BY d.created DESC,d.id DESC`);
export async function draftStatus(id:string):Promise<DraftStatus>{
 const [d]=await rows<Omit<DraftStatus,'approved'>&{approved:number}>(`SELECT CAST(d.output->>'$.id' AS UNSIGNED) revision,COALESCE(d.output->>'$.approved','0') IN ('true','1') approved,j.status,d.published,d.publishing,CONCAT(COALESCE(j.state->>'$.run',''),':',COALESCE(j.state->>'$.dispatchrun','')) jobRun,CONCAT(j.state->>'$.layeredit.request.requestId',':',j.state->>'$.layeredit.status') layerEdit FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=?`,[id]);
 if(!d)throw new Problem(404,'Không tìm thấy bản nháp');
 return {revision:d.revision===null?null:Number(d.revision),approved:!!d.approved,status:d.status,published:d.published,publishing:d.publishing,layerEdit:d.layerEdit,jobRun:d.jobRun};
}
export async function detail(id:string):Promise<Detail>{
 const [d]=await rows<Draft&Pick<Detail,'output'|'published'|'publishing'|'export_path'>&{voice:string|null;skill_id:string|null;skill_snapshot:Skill|null;channel_profile:ChannelProfile|null}>(summary+' WHERE d.id=?',[id]);if(!d)throw new Problem(404,'Không tìm thấy bản nháp');
 // Drafts created before snapshots retain their existing profile lookup behavior.
 const [sources,[job],skill]=await Promise.all([rows<Source>('SELECT * FROM sources WHERE draft_id=? ORDER BY id',[id]),rows<{plan:Plan|null;events:Detail['events'];state:Record<string,any>}>('SELECT plan,events,state FROM jobs WHERE draft_id=?',[id]),d.skill_snapshot||(d.skill_id?getSkill(d.skill_id):null)]);
 const {skill_snapshot:_snapshot,...draft}=d;
 return {...draft,channelProfile:configureChannelProfile(d.channel_profile),sources,...job,events:job.events||[],state:job.state||{},skill,brand:{...defaultSettings,...skill?.settings,...(d.voice?{voice:d.voice}:{})}};
}
export async function saveVersion(id:string,baseId:number|null,caption:string,timeline:TimelineState,generated=false,expectedHead=baseId){
 return transaction(async c=>{
  const [d]=await rows<{output:Version|null;published:unknown;publishing:any[]|null;status:string;state:any}>('SELECT d.output,d.published,d.publishing,j.status,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[id],c);if(!d)throw new Problem(404,'Bản nháp không tồn tại');if(d.output?.finalized)throw new Problem(409,'Bản cũ chỉ còn MP4; dữ liệu biên tập đã bị thu hồi.');if(d.published)throw new Problem(409,'Video đã đăng. Hãy tạo bản sửa riêng để không thay đổi bài đã đăng.');
  if(d.state.deleteCleanup||!generated&&['queued','running'].includes(d.status)||d.publishing?.length)throw new Problem(409,'Đang có tác vụ hoặc lịch đăng; chưa thể lưu bản mới');
  if((d.output?.id??null)!==expectedHead)throw new Problem(409,'Bản dựng đã thay đổi. Mở lại trước khi lưu.');
  await archiveRevision(c,id);
  const output:Version={id:Math.max(Date.now(),(d.output?.id||0)+1),number:(d.output?.number||0)+1,caption,timeline,approved:0,created:new Date().toISOString()};
  await c.query('UPDATE drafts SET output=?,export_path=NULL WHERE id=?',[JSON.stringify(output),id]);
  if(!generated)await c.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify({editqacache:d.state.editqacache,editreviewbase:captureEditReviewBase(d)}),id]);
  if(generated)await c.query("UPDATE jobs SET status='done',stage='Sẵn sàng xem và chỉnh sửa',progress=100,error=NULL WHERE draft_id=?",[id]);
  return output;
 });
}
export async function approve(id:string,version:number,options:{cx?:PoolConnection;expectedHash?:string}={}){
 const apply=async(c:PoolConnection)=>{
  const [d]=await rows<{output:Version|null;status:string;format:Format;export_path:string|null}>('SELECT d.output,d.format,d.export_path,j.status FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[id],c);
  if(d&&['running','queued'].includes(d.status))throw new Problem(409,'Chờ tác vụ hoàn thành trước khi duyệt');
  if(!d?.output||d.output.id!==version)throw new Problem(409,'Bản dựng đã thay đổi');
  if(d.format==='video'){
   const {savedExport}=await import('../services/render');
   const file=await savedExport(d.export_path,d.output.finalized?.frames??duration(d.output.timeline),d.output.finalized);
   if(!file)throw new Problem(409,'Cần có MP4 của phiên bản hiện tại trước khi duyệt.');
   if(options.expectedHash){const {fileIdentity}=await import('../services/artifacts');if(await fileIdentity(file)!==options.expectedHash)throw new Problem(409,'MP4 hiện tại không khớp bản đã giao khách.');}
  }
  await c.query("UPDATE drafts SET output=JSON_SET(output,'$.approved',true,'$.approved_at',?) WHERE id=?",[new Date().toISOString(),id]);
 };
 if(options.cx)await apply(options.cx);else await transaction(apply);
}
export async function progress(id:string,stage:string,n:number){await writeJob(id,'stage=?,progress=GREATEST(progress,?)',[stage,n]);}
export async function logEvent(id:string,agent:string,message:string){await writeJob(id,"events=JSON_ARRAY_APPEND(COALESCE(events,JSON_ARRAY()),'$',JSON_OBJECT('agent',?,'message',?,'created',?))",[agent,message,new Date().toISOString()]);}
export async function checkpoint(id:string,key:string,value:unknown){if(!/^[a-z][a-z0-9]*$/.test(key))throw Error('Invalid checkpoint');await writeJob(id,'state=JSON_SET(COALESCE(state,JSON_OBJECT()),?,CAST(? AS JSON))',['$.'+key,JSON.stringify(value)]);}
