import {readFile,writeFile,rename,rm,mkdir,stat,open} from 'node:fs/promises';
import {openAsBlob} from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {storage,Problem,rows,db} from '../config/db';
import {fingerprint} from './artifacts';
import {protectPrivateFile} from './privateFiles';
import type {RemoteChannel,PublishingPlatform} from '../../../../shared/publishing';

export interface EcosystemConfig {n8nUrl:string;bufferApiKey:string}
export const bufferEndpoint='https://api.buffer.com';
const uploadEndpoint='https://uploads.buffer.com/uploads';
const configPath=path.join(storage,'ecosystem.json');
const defaults=():EcosystemConfig=>({n8nUrl:process.env.N8N_URL||'http://127.0.0.1:5678',bufferApiKey:process.env.BUFFER_API_KEY||''});
const known=(p:Partial<EcosystemConfig>)=>Object.fromEntries(Object.entries(p).filter(([k,v])=>['n8nUrl','bufferApiKey'].includes(k)&&typeof v==='string'));
let configurationQueue=Promise.resolve();
export function withPublishingConfiguration<T>(work:()=>Promise<T>):Promise<T>{
 const result=configurationQueue.then(async()=>{const cx=await db.getConnection(),name='studio-publish-'+fingerprint(storage).slice(0,24);let locked=false;
  try{const [lock]=await rows<{ok:number}>('SELECT GET_LOCK(?,0) ok',[name],cx);if(!lock.ok)throw new Problem(409,'Cấu hình đăng đang được cập nhật; thử lại sau');locked=true;return await work();}
  finally{if(locked)await cx.query('SELECT RELEASE_LOCK(?)',[name]);cx.release();}});
 configurationQueue=result.then(()=>{},()=>{});return result;
}
export async function getEcosystemConfig():Promise<EcosystemConfig>{try{return {...defaults(),...known(JSON.parse(await readFile(configPath,'utf8')))};}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return defaults();throw new Problem(500,'Không đọc được cấu hình kết nối');}}
export async function saveEcosystemConfig(patch:Partial<EcosystemConfig>){
 return withPublishingConfiguration(async()=>{
  const current=await getEcosystemConfig(),values=known(patch);if(typeof values.bufferApiKey==='string'&&!values.bufferApiKey.trim())delete values.bufferApiKey;
  const next={...current,...values};next.bufferApiKey=next.bufferApiKey.trim();
  if(values.bufferApiKey){
   const channels=await remoteChannels(next);
   const bound=await rows<any>("SELECT integration_id,organization_id FROM publishing_accounts WHERE enabled=TRUE OR id IN (SELECT account_id FROM publication_attempts WHERE status IN ('preparing','sending','uncertain','scheduled') OR (status='failed' AND remote_post_id IS NOT NULL))");
   if(bound.some(a=>!channels.some(c=>c.id===a.integration_id&&c.organizationId===a.organization_id)))throw new Problem(409,'Khóa Buffer mới không truy cập được các kênh đang gắn hoặc đang có lịch. Xử lý các lịch trước khi đổi tài khoản Buffer.');
  }
  await mkdir(storage,{recursive:true});const temp=configPath+'.'+crypto.randomUUID()+'.tmp';
  try{await writeFile(temp,JSON.stringify(next,null,2),{mode:0o600,flag:'wx'});await protectPrivateFile(temp);await rename(temp,configPath);}finally{await rm(temp,{force:true});}return next;
 });
}
export const publishingEnabled=()=>process.env.STUDIO_PUBLISHING_ENABLED==='1';
export function requirePublishing(){if(!publishingEnabled())throw new Problem(403,'Đăng thật đang tắt. Chỉ bật sau khi chủ hệ thống duyệt.');}
export class BufferRejected extends Error {}
const safe=(message:string,config:EcosystemConfig)=>{const key=config.bufferApiKey.trim();return (key?message.replaceAll(key,'[key]'):message).slice(0,500);};
function apiKey(config:EcosystemConfig){const key=config.bufferApiKey.trim();if(!key)throw new Problem(400,'Chưa có Buffer API Key');if(/[\s\x00-\x1f\x7f]/.test(key))throw new Problem(400,'API key không hợp lệ; chỉ dán mã khóa, không thêm Bearer hoặc xuống dòng');return key;}
export async function bufferQuery<T>(config:EcosystemConfig,query:string,variables:Record<string,unknown>={}):Promise<T>{
 const key=apiKey(config);
 if(/^\s*mutation\b/.test(query))requirePublishing();
 const response=await fetch(bufferEndpoint,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Problem(502,'Buffer HTTP '+response.status+(response.status===403?'; kiểm tra quyền của API key':'') );
 const result=await response.json() as {data?:T;errors?:{message:string}[]};
 if(result.errors?.length||!result.data)throw new Problem(502,'Buffer: '+safe(result.errors?.map(e=>e.message).join('; ')||'Không nhận được dữ liệu',config));return result.data;
}
export async function remoteChannels(config=undefined as EcosystemConfig|undefined):Promise<RemoteChannel[]>{
 const cfg=config||await getEcosystemConfig();
 const account=z.object({account:z.object({organizations:z.array(z.object({id:z.string(),name:z.string()}))})}).parse(await bufferQuery(cfg,'query StudioOrganizations { account { organizations { id name } } }'));
 const channels:RemoteChannel[]=[];
 for(const org of account.account.organizations){
  const result=z.object({channels:z.array(z.object({id:z.string(),name:z.string(),displayName:z.string().nullable(),service:z.string(),type:z.string(),organizationId:z.string(),isDisconnected:z.boolean(),isLocked:z.boolean(),isQueuePaused:z.boolean(),allowedActions:z.array(z.string())}))}).parse(await bufferQuery(cfg,'query StudioChannels($organizationId: OrganizationId!) { channels(input:{organizationId:$organizationId}) { id name displayName service type organizationId isDisconnected isLocked isQueuePaused allowedActions } }',{organizationId:org.id}));
  for(const c of result.channels){
   if(!['tiktok','facebook','threads','youtube','instagram'].includes(c.service))continue;
   if(c.organizationId!==org.id)throw new Problem(502,'Buffer trả kênh không khớp tổ chức');
   const reason=c.isDisconnected?'Cần kết nối lại trong Buffer':c.isLocked?'Kênh bị khóa theo hạn mức Buffer':c.isQueuePaused?'Lịch đăng đang tạm dừng trong Buffer':!c.allowedActions.includes('scheduleUpdates')?'Khóa/tài khoản chưa có quyền lên lịch':c.service==='instagram'&&c.type==='profile'?'Instagram cá nhân chỉ nhắc đăng tay; cần Creator hoặc Business để tự đăng':c.service==='facebook'&&c.type!=='page'?'Chỉ Facebook Page hỗ trợ tự đăng qua Buffer':undefined;
   channels.push({id:c.id,name:c.displayName||c.name,profile:c.name,platform:c.service as PublishingPlatform,organizationId:org.id,organizationName:org.name,accountType:c.type,disabled:!!reason,reason});
  }
 }return channels;
}
export interface BufferAsset {id:string;source:string;organizationId:string}
export async function uploadBuffer(config:EcosystemConfig,file:string,organizationId:string):Promise<BufferAsset>{
 requirePublishing();const key=apiKey(config);
 const size=(await stat(file)).size;if(size<=0||size>1024**3)throw new Problem(400,'Buffer nhận video tối đa 1 GiB');
 const filename=path.basename(file),metadata='filename '+Buffer.from(filename).toString('base64')+',organizationId '+Buffer.from(organizationId).toString('base64');
 const headers={Authorization:'Bearer '+key,'Tus-Resumable':'1.0.0'};
 let location:string|undefined;
 const readAsset=async(response:Response)=>{
  if(!response.ok)throw new Problem(502,'Tải video lên Buffer HTTP '+response.status+(response.status===403?'; API key cần quyền assets:write':''));
  const a=z.object({id:z.string().min(1),source:z.url(),status:z.literal('ready'),type:z.literal('video')}).parse(await response.json());
  if(new URL(a.source).protocol!=='https:')throw new Problem(502,'Buffer trả địa chỉ media không hợp lệ');return {id:a.id,source:a.source,organizationId};
 };
 if(size<=96*1024**2)return readAsset(await fetch(uploadEndpoint,{method:'POST',headers:{...headers,'Content-Type':'application/offset+octet-stream','Upload-Length':String(size),'Upload-Metadata':metadata},body:await openAsBlob(file),redirect:'error',signal:AbortSignal.timeout(180000)}));
 // tus uploads stay below Buffer's 100 MiB request limit; never load a full MP4 into RAM.
 const handle=await open(file,'r');
 try{
  const created=await fetch(uploadEndpoint,{method:'POST',headers:{...headers,'Upload-Length':String(size),'Upload-Metadata':metadata},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(created.status!==201)throw new Problem(502,'Khởi tạo upload Buffer HTTP '+created.status);
  const raw=created.headers.get('Location');if(!raw)throw new Problem(502,'Buffer không trả địa chỉ upload');const url=new URL(raw,uploadEndpoint);
  if(url.origin!=='https://uploads.buffer.com'||!url.pathname.startsWith('/uploads/'))throw new Problem(502,'Địa chỉ upload Buffer không hợp lệ');location=url.href;
  for(let offset=0;offset<size;){
   requirePublishing();const part=Buffer.alloc(Math.min(48*1024**2,size-offset));const {bytesRead}=await handle.read(part,0,part.length,offset);if(bytesRead!==part.length)throw new Problem(409,'MP4 thay đổi trong lúc upload');
   const response=await fetch(location,{method:'PATCH',headers:{...headers,'Content-Type':'application/offset+octet-stream','Upload-Offset':String(offset)},body:part,redirect:'error',signal:AbortSignal.timeout(180000)});offset+=bytesRead;
   if(offset===size){const asset=await readAsset(response);location=undefined;return asset;}
   if(response.status!==204||response.headers.get('Upload-Offset')!==String(offset))throw new Problem(502,'Buffer chưa nhận đủ phần video; chưa tạo lịch');
  }throw new Problem(502,'Upload Buffer không hoàn tất');
 }finally{
  await handle.close();if(location&&publishingEnabled())await fetch(location,{method:'DELETE',headers,redirect:'error',signal:AbortSignal.timeout(5000)}).catch(()=>{});
 }
}
export const bufferPostFields='id channelId text dueAt status externalLink schedulingType shareMode assets { id } error { message }';
export const bufferPost=z.object({id:z.string(),channelId:z.string(),text:z.string(),dueAt:z.string().nullable(),status:z.enum(['draft','error','needs_approval','scheduled','sending','sent']),externalLink:z.string().nullable(),schedulingType:z.string().nullable(),shareMode:z.string(),assets:z.array(z.object({id:z.string().nullable()})),error:z.object({message:z.string()}).nullable()});
export async function createBufferPost(config:EcosystemConfig,input:Record<string,unknown>){
 const data=await bufferQuery<{createPost:{__typename:string;post?:unknown;message?:string}}>(config,'mutation StudioSchedule($input:CreatePostInput!) { createPost(input:$input) { __typename ... on PostActionSuccess { post { '+bufferPostFields+' } } ... on MutationError { message } } }',{input});
 const value=data.createPost;if(value.__typename!=='PostActionSuccess'){if(value.message)throw new BufferRejected(safe(value.message,config));throw new Problem(502,'Buffer không trả biên nhận lịch');}return bufferPost.parse(value.post);
}
export async function bufferPostsByIds(config:EcosystemConfig,ids:string[]){
 const found:z.infer<typeof bufferPost>[]=[];
 for(let i=0;i<ids.length;i+=20){const batch=ids.slice(i,i+20),variables=Object.fromEntries(batch.map((id,n)=>['id'+n,id]));
  const data=await bufferQuery<Record<string,unknown>>(config,'query StudioPostStates('+batch.map((_,n)=>'$id'+n+':PostId!').join(',')+') { '+batch.map((_,n)=>'p'+n+':post(input:{id:$id'+n+'}) { '+bufferPostFields+' }').join(' ')+' }',variables);
  for(const value of Object.values(data))if(value)found.push(bufferPost.parse(value));
 }return found;
}
export async function bufferPostsForChannels(config:EcosystemConfig,organizationId:string,channelIds:string[]){
 const posts:z.infer<typeof bufferPost>[]=[];let after:string|null=null;
 for(let page=0;page<100;page++){
  const data:unknown=await bufferQuery(config,'query StudioFindPosts($input:PostsInput!,$after:String) { posts(input:$input,first:100,after:$after) { edges { node { '+bufferPostFields+' } } pageInfo { hasNextPage endCursor } } }',{input:{organizationId,filter:{channelIds}},after});
  const result=z.object({posts:z.object({edges:z.array(z.object({node:bufferPost})),pageInfo:z.object({hasNextPage:z.boolean(),endCursor:z.string().nullable()})})}).parse(data).posts;
  posts.push(...result.edges.map(e=>e.node));if(!result.pageInfo.hasNextPage)return posts;
  if(!result.pageInfo.endCursor||result.pageInfo.endCursor===after)throw new Problem(502,'Buffer phân trang chưa đầy đủ; không được kết luận chưa tạo bài');after=result.pageInfo.endCursor;
 }throw new Problem(502,'Danh sách Buffer quá dài để đối soát hết; giữ nguyên trạng thái, không gửi lại');
}
export async function checkEcosystemStatus(){
 const config=await getEcosystemConfig();let error:string|null=null;
 const buffer=config.bufferApiKey.trim()?await remoteChannels(config).then(()=>({online:true,status:200})).catch(e=>{error=e instanceof Error?e.message:'Không kết nối được Buffer';return {online:false};}):{online:false};
 return {config:{n8nUrl:config.n8nUrl},bufferKeyConfigured:!!config.bufferApiKey.trim(),publishingEnabled:publishingEnabled(),services:{buffer:{...buffer,url:bufferEndpoint,label:'Buffer · Lên lịch tự đăng',error}}};
}
