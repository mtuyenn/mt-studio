import {readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {origin,storage,Problem,db,rows,transaction} from '../config/db';
import {duration,type Detail,type Version} from '../../../../shared/types';
import {exportVersion,savedExport} from './render';
export interface EcosystemConfig {n8nUrl:string;postizUrl:string;postizApiKey:string;postizIntegrationId:string}
const configPath=path.join(storage,'ecosystem.json');
const defaults:EcosystemConfig={n8nUrl:process.env.N8N_URL||'http://127.0.0.1:5678',postizUrl:process.env.POSTIZ_URL||'http://127.0.0.1:4200',postizApiKey:process.env.POSTIZ_API_KEY||'',postizIntegrationId:process.env.POSTIZ_INTEGRATION_ID||''};
const known=(value:Partial<EcosystemConfig>)=>Object.fromEntries(Object.entries(value).filter(([key,v])=>Object.hasOwn(defaults,key)&&typeof v==='string'));
export async function getEcosystemConfig():Promise<EcosystemConfig>{try{return {...defaults,...known(JSON.parse(await readFile(configPath,'utf8')))};}catch{return {...defaults};}}
export async function saveEcosystemConfig(patch:Partial<EcosystemConfig>){const values=known(patch);if(typeof values.postizApiKey==='string'&&!values.postizApiKey.trim())delete values.postizApiKey;const merged={...await getEcosystemConfig(),...values};await writeFile(configPath,JSON.stringify(merged,null,2));return merged;}
async function ping(url:string){try{const response=await fetch(url,{signal:AbortSignal.timeout(2500)});return {online:response.ok,status:response.status};}catch{return {online:false};}}
export async function checkEcosystemStatus(){const config=await getEcosystemConfig();const [n8n,postiz]=await Promise.all([ping(config.n8nUrl.replace(/\/$/,'')+'/healthz'),ping(config.postizUrl)]);return {config:{...config,postizApiKey:''},postizKeyConfigured:!!config.postizApiKey.trim(),services:{n8n:{...n8n,url:config.n8nUrl,label:'n8n · Điều phối tạo và sửa video'},postiz:{...postiz,url:config.postizUrl,label:'Postiz · Đăng đa kênh'}}};}
export async function dispatchApprovedVersion(d:Detail,v:Version){
 const config=await getEcosystemConfig();
 // Check the live head under a row lock, before reserving any external action.
 const attempt=crypto.randomUUID(),name=`approved-${d.id}-r${v.id}${v.timeline.format==='video'?'.mp4':'.png'}`,media='/media/uploads/'+name,shared=path.join(storage,'uploads',name);
 await transaction(async cx=>{
  const [head]=await rows<any>('SELECT d.output,d.published,d.publishing,d.export_path,j.status,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[d.id],cx);
  if(!head||head.output?.id!==v.id||!head.output.approved||head.published||['queued','running'].includes(head.status)||head.state.deleteCleanup||head.state.request&&head.status!=='done')throw new Problem(409,'Bản dựng chưa được duyệt, đã thay đổi, đã đăng hoặc đang xử lý');
  if(head.publishing?.length)throw new Problem(409,'Đã có yêu cầu đăng. Kiểm tra kết quả trước khi gửi tiếp.');
  const [old]=await rows<any>('SELECT status FROM publication_attempts WHERE draft_id=? AND revision=?',[d.id,v.id],cx);
  if(old&&old.status!=='failed')throw new Problem(409,'Yêu cầu đăng đã tồn tại; không tự gửi lại');
  if(!config.postizApiKey.trim()||!config.postizIntegrationId.trim())throw new Problem(400,'Cần Postiz API Key và Integration ID của kênh đăng.');
  await cx.query("INSERT INTO publication_attempts(id,draft_id,revision,status,media) VALUES (?,?,?,'preparing',?) ON DUPLICATE KEY UPDATE id=VALUES(id),status='preparing',media=VALUES(media),response=NULL,error=NULL",[attempt,d.id,v.id,media]);
  await cx.query('UPDATE drafts SET publishing=? WHERE id=?',[JSON.stringify([{attemptId:attempt,revision:v.id,media,file:head.export_path||'',createdAt:new Date().toISOString()}]),d.id]);
 });
 let sending=false;
 try{
  const file=await savedExport(d.export_path,v.finalized?.frames??duration(v.timeline),v.finalized)??await exportVersion(v,'final',undefined,{id:d.id});
  await copyFile(file,shared);
  await transaction(async cx=>{
   const [head]=await rows<any>('SELECT output,published,publishing FROM drafts WHERE id=? FOR UPDATE',[d.id],cx);
   if(head.output?.id!==v.id||head.published||!head.publishing?.some((p:any)=>p.attemptId===attempt))throw new Problem(409,'Bản dựng đã thay đổi trước khi gửi');
   await cx.query("UPDATE publication_attempts SET status='sending',file=? WHERE id=? AND status='preparing'",[file,attempt]);
   await cx.query('UPDATE drafts SET export_path=?,publishing=? WHERE id=?',[file,JSON.stringify(head.publishing.map((p:any)=>p.attemptId===attempt?{...p,file}:p)),d.id]);
  });
  sending=true;
  const mediaOrigin=process.env.POSTIZ_MEDIA_ORIGIN||origin;
  const payload={type:'schedule',date:new Date(Date.now()+10*60000).toISOString(),shortLink:false,tags:[],posts:[{integration:{id:config.postizIntegrationId},value:[{content:v.caption,image:[{id:attempt,path:mediaOrigin+media}]}]}]};
  const response=await fetch(config.postizUrl.replace(/\/$/,'')+'/api/public/v1/posts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:config.postizApiKey.trim(),'Idempotency-Key':attempt},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Postiz HTTP '+response.status);
  const receipt=await response.json();
  await db.query("UPDATE publication_attempts SET status='scheduled',response=?,error=NULL WHERE id=? AND status='sending'",[JSON.stringify(receipt),attempt]);
  await db.query("UPDATE drafts SET publishing=JSON_SET(publishing,'$[0].status','scheduled') WHERE id=?",[d.id]);
  return {ok:true,message:'Đã xếp lịch trên Postiz. Tài nguyên được giữ đến khi có xác nhận đăng thành công.',revision:v.id};
 }catch(error){
  const message=sending?'Chưa xác định Postiz đã nhận lịch hay chưa. File được giữ; kiểm tra Postiz và đối soát trước khi gửi lại.':(error as Error).message;
  await transaction(async cx=>{
   await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[d.id]);
   await cx.query('UPDATE publication_attempts SET status=?,error=? WHERE id=?',[sending?'uncertain':'failed',message,attempt]);
   if(sending)await cx.query("UPDATE drafts SET publishing=JSON_SET(publishing,'$[0].status','uncertain') WHERE id=?",[d.id]);
   if(!sending)await cx.query('UPDATE drafts SET publishing=NULL WHERE id=?',[d.id]);
  });
  if(!sending)await rm(shared,{force:true});
  throw new Problem(sending?503:409,message);
 }
}
export const publicationStatus=(id:string)=>rows('SELECT id,revision,status,response,error,created FROM publication_attempts WHERE draft_id=? ORDER BY created DESC',[id]);
export async function resolvePublication(id:string,attempt:string,outcome:'scheduled'|'not-created',postId?:string){
 return transaction(async cx=>{
  const [head]=await rows<any>('SELECT id FROM drafts WHERE id=? FOR UPDATE',[id],cx);
  const [saved]=await rows<any>('SELECT status FROM publication_attempts WHERE id=? AND draft_id=? FOR UPDATE',[attempt,id],cx);
  if(!head||saved?.status!=='uncertain')throw new Problem(409,'Yêu cầu đăng không còn ở trạng thái cần đối soát');
  if(outcome==='scheduled'&&!postId?.trim())throw new Problem(400,'Nhập mã bài/lịch đã kiểm tra trên Postiz');
  await cx.query('UPDATE publication_attempts SET status=?,response=?,error=NULL WHERE id=?',[outcome==='scheduled'?'scheduled':'failed',outcome==='scheduled'?JSON.stringify({postId,confirmedByOperator:true}):JSON.stringify({confirmedAbsentByOperator:true}),attempt]);
  if(outcome==='scheduled')await cx.query("UPDATE drafts SET publishing=JSON_SET(publishing,'$[0].status','scheduled') WHERE id=?",[id]);
  if(outcome==='not-created')await cx.query('UPDATE drafts SET publishing=NULL WHERE id=?',[id]);
  return {ok:true};
 });
}
export async function recoverPublicationAttempts(){
 await transaction(async cx=>{
  await cx.query("UPDATE drafts d JOIN publication_attempts p ON p.draft_id=d.id SET d.publishing=NULL WHERE p.status='preparing'");
  await cx.query("UPDATE publication_attempts SET status='failed',error='Khởi động lại trước khi gửi; có thể thử lại' WHERE status='preparing'");
  await cx.query("UPDATE drafts d JOIN publication_attempts p ON p.draft_id=d.id SET d.publishing=JSON_SET(d.publishing,'$[0].status','uncertain') WHERE p.status='sending'");
  await cx.query("UPDATE publication_attempts SET status='uncertain',error='Khởi động lại trong lúc gửi. Kiểm tra Postiz trước khi gửi lại.' WHERE status='sending'");
 });
}
