import {readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {origin,storage,Problem,db} from '../config/db';
import type {Detail,Version} from '../../../../shared/types';
import {exportVersion} from './render';
export interface EcosystemConfig {n8nUrl:string;postizUrl:string;postizApiKey:string;postizIntegrationId:string}
const configPath=path.join(storage,'ecosystem.json');
const defaults:EcosystemConfig={n8nUrl:process.env.N8N_URL||'http://127.0.0.1:5678',postizUrl:process.env.POSTIZ_URL||'http://127.0.0.1:4200',postizApiKey:process.env.POSTIZ_API_KEY||'',postizIntegrationId:process.env.POSTIZ_INTEGRATION_ID||''};
const known=(value:Partial<EcosystemConfig>)=>Object.fromEntries(Object.entries(value).filter(([key,v])=>Object.hasOwn(defaults,key)&&typeof v==='string'));
export async function getEcosystemConfig():Promise<EcosystemConfig>{try{return {...defaults,...known(JSON.parse(await readFile(configPath,'utf8')))};}catch{return {...defaults};}}
export async function saveEcosystemConfig(patch:Partial<EcosystemConfig>){const merged={...await getEcosystemConfig(),...known(patch)};await writeFile(configPath,JSON.stringify(merged,null,2));return merged;}
async function ping(url:string){try{const response=await fetch(url,{signal:AbortSignal.timeout(2500)});return {online:response.ok,status:response.status};}catch{return {online:false};}}
export async function checkEcosystemStatus(){const config=await getEcosystemConfig();const [n8n,postiz]=await Promise.all([ping(config.n8nUrl.replace(/\/$/,'')+'/healthz'),ping(config.postizUrl)]);return {config,services:{n8n:{...n8n,url:config.n8nUrl,label:'n8n · Điều phối tạo và sửa video'},postiz:{...postiz,url:config.postizUrl,label:'Postiz · Đăng đa kênh'}}};}
export async function dispatchApprovedVersion(d:Detail,v:Version){
 if(!v.approved)throw new Problem(409,'Duyệt bản dựng trước khi lên lịch đăng');
 const config=await getEcosystemConfig();if(!config.postizApiKey.trim()||!config.postizIntegrationId.trim())throw new Problem(400,'Cần Postiz API Key và Integration ID của kênh đăng.');
 if(d.publishing?.some(p=>p.revision===v.id))throw new Problem(409,'Bản dựng này đã được gửi lên lịch. Chờ xác nhận đăng hoặc chỉnh sửa thành bản dựng mới.');
 const file=await exportVersion(v);const name=`approved-${d.id}-r${v.id}${path.extname(file)}`;const media='/media/uploads/'+name;const shared=path.join(storage,'uploads',name);await copyFile(file,shared);
 try{
  // Postiz must be able to fetch this URL; on Docker use host.docker.internal.
  const mediaOrigin=process.env.POSTIZ_MEDIA_ORIGIN||origin;
  const payload={type:'schedule',date:new Date(Date.now()+10*60000).toISOString(),shortLink:false,tags:[],posts:[{integration:{id:config.postizIntegrationId},value:[{content:v.caption,image:[{id:crypto.randomUUID(),path:mediaOrigin+media}]}]}]};
  const response=await fetch(config.postizUrl.replace(/\/$/,'')+'/api/public/v1/posts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:config.postizApiKey.trim()},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Problem(502,'Postiz HTTP '+response.status+': '+(await response.text()).slice(0,200));const receipt=await response.json();
  await db.query("UPDATE drafts SET publishing=JSON_ARRAY_APPEND(COALESCE(publishing,JSON_ARRAY()),'$',CAST(? AS JSON)) WHERE id=?",[JSON.stringify({revision:v.id,media,file,response:receipt,createdAt:new Date().toISOString()}),d.id]);
  return {ok:true,message:'Đã xếp lịch trên Postiz. Tài nguyên được giữ đến khi có xác nhận đăng thành công.',revision:v.id};
 }catch(e){await rm(shared,{force:true});throw e;}
}
