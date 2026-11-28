import {writeJob} from '../services/activity';
import type {PoolConnection} from 'mysql2/promise';
import {rows,transaction,db,Problem} from '../config/db';
import {defaultVoice} from '../../../../shared/voices';
import {configureChannelProfile} from '../services/channelOutro';
import {defaultChannelProfile,type ChannelProfile,type Brand,type Draft,type Detail,type Format,type Channel,type Template,type Source,type Version,type TimelineState,type Plan,type Skill} from '../../../../shared/types';
export const defaultSettings:Brand={name:'',color:'#111522',tone:'',voice:defaultVoice,template:'auto',contact:'',preferred:'',avoid:'',logo:'',dictionary:{}};
export async function skills(){return rows<Skill>('SELECT * FROM skill ORDER BY created DESC');}
export async function getSkill(id:string){const [s]=await rows<Skill>('SELECT * FROM skill WHERE id=?',[id]);if(!s)throw new Problem(404,'Không tìm thấy skill');return s;}
export async function putSkill(s:Skill){await db.query('INSERT INTO skill(id,name,instructions,settings) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),instructions=VALUES(instructions),settings=VALUES(settings)',[s.id,s.name,s.instructions,JSON.stringify(s.settings)]);}
export interface Input {kind:Source['kind'];label:string;media?:string;extracted?:string}
export async function createDraft(id:string,format:Format,channel:Channel,template:Template,inputs:Input[],topic:string|null=null,voiceId?:string,skillId?:string,channelProfile:ChannelProfile=defaultChannelProfile){
 channelProfile=configureChannelProfile(channelProfile)!;
 if(skillId)await getSkill(skillId);
 await transaction(async c=>{
  await c.query('INSERT INTO drafts(id,format,channel,template,topic,voice,skill_id,channel_profile) VALUES (?,?,?,?,?,?,?,?)',[id,format,channel,template,topic,voiceId||null,skillId||null,JSON.stringify(channelProfile)]);
  await c.query("INSERT INTO jobs(draft_id,state,events) VALUES (?,JSON_OBJECT('run',?),JSON_ARRAY())",[id,crypto.randomUUID()]);
  for(const s of inputs)await c.query('INSERT INTO sources(draft_id,kind,label,media,extracted) VALUES (?,?,?,?,?)',[id,s.kind,s.label,s.media||null,s.extracted||null]);
 });
}
const summary='SELECT d.*,j.status,j.stage,j.progress,j.error FROM drafts d JOIN jobs j ON j.draft_id=d.id';
// Materialize only list fields BEFORE sorting. Otherwise MySQL's filesort can
// carry the entire output/timeline JSON just to extract caption and approved.
// The maximum unsigned LIMIT prevents derived-table merging; it truncates no
// captions or practical result set and preserves the original response/order.
export const listDrafts=()=>rows<Draft>(`SELECT d.id,d.format,d.channel,d.topic,d.created,j.status,j.stage,j.progress,j.error,d.published,d.title,d.approved FROM (SELECT id,format,channel,topic,created,published,JSON_UNQUOTE(JSON_EXTRACT(output,'$.caption')) title,JSON_EXTRACT(output,'$.approved') approved FROM drafts LIMIT 18446744073709551615) d JOIN jobs j ON j.draft_id=d.id ORDER BY d.created DESC,d.id DESC`);
export async function detail(id:string):Promise<Detail>{
 const [d]=await rows<Draft&Pick<Detail,'output'|'published'|'publishing'|'export_path'>&{voice:string|null;skill_id:string|null;channel_profile:ChannelProfile|null}>(summary+' WHERE d.id=?',[id]);if(!d)throw new Problem(404,'Không tìm thấy bản nháp');
 const [sources,[job],skill]=await Promise.all([rows<Source>('SELECT * FROM sources WHERE draft_id=? ORDER BY id',[id]),rows<{plan:Plan|null;events:Detail['events'];state:Record<string,any>}>('SELECT plan,events,state FROM jobs WHERE draft_id=?',[id]),d.skill_id?getSkill(d.skill_id):null]);
 return {...d,channelProfile:configureChannelProfile(d.channel_profile),sources,...job,events:job.events||[],state:job.state||{},skill,brand:{...defaultSettings,...skill?.settings,...(d.voice?{voice:d.voice}:{})}};
}
export async function saveVersion(id:string,baseId:number|null,caption:string,timeline:TimelineState,generated=false,expectedHead=baseId){
 return transaction(async c=>{
  const [d]=await rows<{output:Version|null;published:unknown}>('SELECT output,published FROM drafts WHERE id=? FOR UPDATE',[id],c);if(!d)throw new Problem(404,'Bản nháp không tồn tại');if(d.published)throw new Problem(409,'Video đã đăng và được lưu trạng thái hoàn tất. Hãy tạo yêu cầu mới.');
  if((d.output?.id??null)!==expectedHead)throw new Problem(409,'Bản dựng đã thay đổi. Mở lại trước khi lưu.');
  const output:Version={id:Math.max(Date.now(),(d.output?.id||0)+1),number:(d.output?.number||0)+1,caption,timeline,approved:0,created:new Date().toISOString()};
  await c.query('UPDATE drafts SET output=?,export_path=NULL WHERE id=?',[JSON.stringify(output),id]);
  if(generated)await c.query("UPDATE jobs SET status='done',stage='Sẵn sàng xem và chỉnh sửa',progress=100,error=NULL WHERE draft_id=?",[id]);
  return output;
 });
}
export async function approve(id:string,version:number){await transaction(async c=>{
 const [d]=await rows<{output:Version|null}>('SELECT output FROM drafts WHERE id=? FOR UPDATE',[id],c);if(!d?.output||d.output.id!==version)throw new Problem(409,'Bản dựng đã thay đổi');
 await c.query("UPDATE drafts SET output=JSON_SET(output,'$.approved',true,'$.approved_at',?) WHERE id=?",[new Date().toISOString(),id]);
});}
export async function progress(id:string,stage:string,n:number){await writeJob(id,'stage=?,progress=GREATEST(progress,?)',[stage,n]);}
export async function logEvent(id:string,agent:string,message:string){await writeJob(id,"events=JSON_ARRAY_APPEND(COALESCE(events,JSON_ARRAY()),'$',JSON_OBJECT('agent',?,'message',?,'created',?))",[agent,message,new Date().toISOString()]);}
export async function checkpoint(id:string,key:string,value:unknown){if(!/^[a-z][a-z0-9]*$/.test(key))throw Error('Invalid checkpoint');await writeJob(id,'state=JSON_SET(COALESCE(state,JSON_OBJECT()),?,CAST(? AS JSON))',['$.'+key,JSON.stringify(value)]);}
