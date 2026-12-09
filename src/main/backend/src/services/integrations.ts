import {z} from 'zod';
import {db,rows,transaction,Problem} from '../config/db';
import {detail} from '../models/studio';
import {duration,type Detail,type Version} from '../../../../shared/types';
import type {PublicationView,PublicationAttempt,PublicationTarget,PublishingAccount} from '../../../../shared/publishing';
import {savedExport,exportVersion} from './render';
import {publishingAccounts} from './publishingAccounts';
import {fingerprint} from './artifacts';
import {getEcosystemConfig,bufferEndpoint,uploadBuffer,createBufferPost,bufferPostsByIds,bufferPostsForChannels,BufferRejected,remoteChannels,publishingEnabled,requirePublishing,withPublishingConfiguration} from './buffer';
export {getEcosystemConfig,saveEcosystemConfig,checkEcosystemStatus} from './buffer';

const youtube=z.object({title:z.string().trim().min(1).max(100),privacy:z.enum(['public','private','unlisted']),madeForKids:z.boolean(),categoryId:z.enum(['22','24','26','27','28'])}).strict();
export const publicationRequest=z.object({
 expectedRevision:z.number().int().positive(),confirmed:z.literal(true),
 targets:z.array(z.object({accountId:z.string().uuid(),scheduledAt:z.string().datetime({offset:true}),caption:z.string().trim().min(1).max(2200),isAiGenerated:z.boolean(),youtube:youtube.optional()}).strict()).min(1).max(20),
}).strict();
type Input=z.infer<typeof publicationRequest>;
type Target={accountName:string;platform:PublishingAccount['platform'];integrationId:string;skillId:string;provider:string;organizationId:string;accountType:string;settings:Record<string,unknown>};
const iso=(value:string|Date)=>new Date(value).toISOString();
const message=(e:unknown)=>e instanceof Error?e.message.slice(0,600):'Không hoàn tất được yêu cầu đăng';
async function projection(cx:any,id:string){
 const [head]=await rows<any>('SELECT output,published FROM drafts WHERE id=?',[id],cx);if(!head)return;
 const pending=await rows<any>("SELECT id attemptId,revision,COALESCE(media,'') media,COALESCE(file,'') file,response,status,account_id accountId,scheduled_at scheduledAt,created createdAt FROM publication_attempts WHERE draft_id=? AND status IN ('preparing','sending','uncertain','scheduled') ORDER BY created,id",[id],cx);
 const posted=await rows<any>("SELECT remote_post_id postId,published_url url,account_id accountId,target FROM publication_attempts WHERE draft_id=? AND revision=? AND status='published' ORDER BY updated,id",[id,head.output?.id||0],cx);
 const published=posted.length?{revision:head.output.id,url:posted[posted.length-1].url,posts:posted.map(({target,...post}:any)=>({...post,platform:target?.platform,accountName:target?.accountName}))}:head.published;
 await cx.query('UPDATE drafts SET publishing=?,published=? WHERE id=?',[pending.length?JSON.stringify(pending):null,published?JSON.stringify(published):null,id]);
}
function makeTarget(account:PublishingAccount,input:PublicationTarget,provider:string):Target{
 if(!account.enabled)throw new Problem(409,'Tài khoản '+account.name+' đã ngắt');
 if(account.platform==='threads'&&input.caption.length>500)throw new Problem(400,'Caption Threads tối đa 500 ký tự');
 if(account.platform==='youtube'&&!input.youtube)throw new Problem(400,'Điền tiêu đề và thiết lập YouTube cho '+account.name);
 if(account.platform!=='youtube'&&input.youtube)throw new Problem(400,'Thiết lập YouTube không áp dụng cho '+account.name);
 const settings=account.platform==='tiktok'?{tiktok:{isAiGenerated:input.isAiGenerated}}:account.platform==='youtube'?{youtube:{...input.youtube,type:'short',isAiGenerated:input.isAiGenerated}}:account.platform==='instagram'?{instagram:{type:'reel',shouldShareToFeed:true,isAiGenerated:input.isAiGenerated}}:account.platform==='facebook'?{facebook:{type:'reel'}}:{};
 return {accountName:account.name,platform:account.platform,integrationId:account.integrationId,skillId:account.skillId,provider,organizationId:account.organizationId,accountType:account.accountType,settings};
}
function future(value:string){const at=Date.parse(value);if(!Number.isFinite(at)||at<Date.now()+60000||at>Date.now()+366*86400000)throw new Problem(400,'Giờ đăng phải cách hiện tại ít nhất 1 phút và trong một năm tới');return iso(value);}
async function targetsFor(d:Detail,input:Input){
 if(d.format!=='video')throw new Problem(400,'Luồng Buffer này chỉ lên lịch cho video');
 if(d.output?.id!==input.expectedRevision||!d.output.approved||['running','queued'].includes(d.status)||d.state.deleteCleanup||d.state.request&&d.status!=='done')throw new Problem(409,'Bản dựng chưa duyệt, đã thay đổi hoặc đang xử lý');
 const profile=d.skill?.id;if(!profile)throw new Problem(400,'Video cần có hồ sơ khách hàng để chọn tài khoản đăng');
 if(new Set(input.targets.map(t=>t.accountId)).size!==input.targets.length)throw new Problem(400,'Một tài khoản chỉ xuất hiện một lần trong lượt đăng');
 const accounts=await publishingAccounts(profile),provider=bufferEndpoint;
 return input.targets.map(t=>{const account=accounts.find(a=>a.id===t.accountId);if(!account)throw new Problem(403,'Tài khoản không thuộc hồ sơ của video');return {...t,scheduledAt:future(t.scheduledAt),target:makeTarget(account,t,provider)};});
}
export async function previewPublication(d:Detail,raw:unknown){
 const input=publicationRequest.parse(raw),targets=await targetsFor(d,input);
 return {enabled:publishingEnabled(),revision:input.expectedRevision,targets:targets.map(t=>({accountId:t.accountId,accountName:t.target.accountName,platform:t.target.platform,scheduledAt:t.scheduledAt,caption:t.caption,settings:t.target.settings}))};
}
export async function dispatchApprovedVersion(d:Detail,v:Version,raw:unknown){
 requirePublishing();const input=publicationRequest.parse(raw);if(v.id!==input.expectedRevision)throw new Problem(409,'Phiên bản đã thay đổi');
 const fresh:string[]=[],ids:string[]=[];
 const config=await withPublishingConfiguration(async()=>{
 const targets=await targetsFor(d,input),config=await getEcosystemConfig();
 if(!config.bufferApiKey.trim())throw new Problem(400,'Chưa có Buffer API Key');
 await transaction(async cx=>{
  const [head]=await rows<any>('SELECT d.output,d.skill_id,j.status,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[d.id],cx);
  if(!head||head.output?.id!==v.id||!head.output.approved||['queued','running'].includes(head.status)||head.state.deleteCleanup||head.state.request&&head.status!=='done'||head.skill_id!==d.skill?.id)throw new Problem(409,'Bản dựng đã thay đổi trước khi lên lịch');
  for(const t of [...targets].sort((a,b)=>a.accountId.localeCompare(b.accountId))){
   const [account]=await rows<any>('SELECT skill_id,enabled FROM publishing_accounts WHERE id=? FOR UPDATE',[t.accountId],cx);
   if(!account?.enabled||account.skill_id!==d.skill!.id)throw new Problem(403,'Tài khoản không còn thuộc hồ sơ hoặc đã ngắt');
   const [old]=await rows<any>('SELECT * FROM publication_attempts WHERE draft_id=? AND revision=? AND account_id=? FOR UPDATE',[d.id,v.id,t.accountId],cx);
   if(old&&(old.status!=='failed'||old.remote_post_id)){
    if(iso(old.scheduled_at)!==t.scheduledAt||old.caption!==t.caption||fingerprint(old.target?.settings)!==fingerprint(t.target.settings))throw new Problem(409,'Tài khoản '+t.target.accountName+' đã có lịch cho phiên bản này. Kiểm tra lịch hiện có, không tạo thêm.');
    ids.push(old.id);continue;
   }
   const id=crypto.randomUUID();fresh.push(id);ids.push(id);
   if(old)await cx.query("UPDATE publication_attempts SET id=?,status='preparing',target=?,scheduled_at=?,caption=?,error=NULL,checked_at=NULL WHERE id=?",[id,JSON.stringify(t.target),new Date(t.scheduledAt),t.caption,old.id]);
   else await cx.query("INSERT INTO publication_attempts(id,draft_id,revision,status,account_id,target,scheduled_at,caption) VALUES (?,?,?,'preparing',?,?,?,?)",[id,d.id,v.id,t.accountId,JSON.stringify(t.target),new Date(t.scheduledAt),t.caption]);
  }
  await projection(cx,d.id);
 });
 return config;
 });
 let connected:ReturnType<typeof remoteChannels>|undefined,exported:Promise<string>|undefined;
 const uploaded=new Map<string,ReturnType<typeof uploadBuffer>>();
 async function deliver(id:string){
  let sent=false;
  try{
   const [attempt]=await rows<any>('SELECT * FROM publication_attempts WHERE id=?',[id]);if(attempt.status!=='preparing')return;
   const target=attempt.target as Target;
   const channel=(await (connected??=remoteChannels(config))).find(c=>c.id===target.integrationId);
   if(!channel||channel.disabled||channel.platform!==target.platform||channel.organizationId!==target.organizationId||channel.accountType!==target.accountType)throw new Problem(409,channel?.reason||'Tài khoản trên Buffer đã ngắt hoặc thay đổi');
   const file=await (exported??=(async()=>await savedExport(d.export_path,v.finalized?.frames??duration(v.timeline),v.finalized)??await exportVersion(v,'final',undefined,{id:d.id}))());
   await db.query("UPDATE publication_attempts SET file=? WHERE id=? AND status='preparing'",[file,id]);
   if(!uploaded.has(target.organizationId))uploaded.set(target.organizationId,uploadBuffer(config,file,target.organizationId));
   const media=await uploaded.get(target.organizationId)!;
   await transaction(async cx=>{
    const [head]=await rows<any>('SELECT output FROM drafts WHERE id=? FOR UPDATE',[d.id],cx);
    if(head?.output?.id!==v.id||!head.output.approved)throw new Problem(409,'Bản dựng đã đổi sau khi upload');
    if(Date.parse(iso(attempt.scheduled_at))<=Date.now()+5000)throw new Problem(409,'Giờ đăng đã quá gần sau khi upload. Chọn lại giờ để gửi.');
    const [changed]=await cx.query<import('mysql2').ResultSetHeader>("UPDATE publication_attempts SET status='sending',remote_media=? WHERE id=? AND status='preparing'",[JSON.stringify(media),id]);
    if(!changed.affectedRows)throw new Problem(409,'Lượt đăng đã được xử lý');await projection(cx,d.id);
   });
   requirePublishing();sent=true;
   const payload={text:attempt.caption,channelId:target.integrationId,mode:'customScheduled',dueAt:iso(attempt.scheduled_at),schedulingType:'automatic',saveToDraft:false,assets:[{video:{id:media.id}}],metadata:target.settings};
   const receipt=await createBufferPost(config,payload);
   if(!samePost({...attempt,remote_media:media},receipt)||receipt.status!=='scheduled'||receipt.schedulingType!=='automatic'||receipt.shareMode!=='customScheduled')throw Error('Biên nhận Buffer chưa xác nhận đúng lịch tự đăng, tài khoản, MP4 và giờ đã chọn');
   await transaction(async cx=>{
    await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[d.id]);
    await cx.query("UPDATE publication_attempts SET status='scheduled',remote_post_id=?,response=?,error=NULL,checked_at=NOW(3) WHERE id=? AND status='sending'",[receipt.id,JSON.stringify(receipt),id]);await projection(cx,d.id);
   });
  }catch(error){
   await transaction(async cx=>{
    await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[d.id]);
    const uncertain=sent&&!(error instanceof BufferRejected);
    await cx.query("UPDATE publication_attempts SET status=?,error=? WHERE id=? AND status IN ('preparing','sending')",[uncertain?'uncertain':'failed',uncertain?'Chưa biết Buffer đã tạo lịch hay chưa. Đối soát trước khi gửi lại.':message(error),id]);await projection(cx,d.id);
   });
  }
 }
 for(let i=0;i<fresh.length;i+=3)await Promise.all(fresh.slice(i,i+3).map(deliver));
 const all=await publicationAttempts(d.id);return {ok:ids.every(id=>all.some(a=>a.id===id&&['scheduled','published'].includes(a.status))),attempts:all,message:'Đã xử lý '+ids.length+' kênh. Xem kết quả riêng từng tài khoản.'};
}
export async function publicationAttempts(id:string):Promise<PublicationAttempt[]>{
 const found=await rows<any>('SELECT * FROM publication_attempts WHERE draft_id=? ORDER BY created DESC,id',[id]);
 return found.map(a=>({id:a.id,revision:Number(a.revision),accountId:a.account_id,accountName:a.target?.accountName||'Lịch cũ chưa gắn tài khoản',platform:a.target?.platform||'',status:a.status,scheduledAt:a.scheduled_at?iso(a.scheduled_at):null,checkedAt:a.checked_at?iso(a.checked_at):null,caption:a.caption||'',postId:a.remote_post_id,url:a.published_url,error:a.error,canRetry:a.status==='failed'&&!a.remote_post_id,created:iso(a.created)}));
}
export async function publicationStatus(id:string):Promise<PublicationView>{
 const d=await detail(id);return {enabled:publishingEnabled(),profileId:d.skill?.id||null,accounts:d.skill?await publishingAccounts(d.skill.id):[],attempts:await publicationAttempts(id)};
}
async function remotePosts(config:Awaited<ReturnType<typeof getEcosystemConfig>>,attempts:any[]){
 const posts:Awaited<ReturnType<typeof bufferPostsForChannels>>=[];
 for(const org of new Set(attempts.map(a=>a.target.organizationId as string)))posts.push(...await bufferPostsForChannels(config,org,Array.from(new Set(attempts.filter(a=>a.target.organizationId===org).map(a=>a.target.integrationId as string)))));
 return posts;
}
function samePost(a:any,p:any){return p.channelId===a.target?.integrationId&&p.text===a.caption&&p.dueAt&&Math.abs(Date.parse(p.dueAt)-Date.parse(iso(a.scheduled_at)))<=1000&&p.assets.some((asset:any)=>asset.id===a.remote_media?.id);}
export async function recordPublished(id:string,receipt:{attemptId:string;status:'published';revision:number;platform:string;postId:string;url:string;publishedAt:string}){
 return transaction(async cx=>{
  await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[id]);const [a]=await rows<any>('SELECT * FROM publication_attempts WHERE id=? AND draft_id=? FOR UPDATE',[receipt.attemptId,id],cx);
  if(!a||Number(a.revision)!==receipt.revision||a.remote_post_id!==receipt.postId||a.target?.platform!==receipt.platform)throw new Problem(409,'Biên nhận không khớp tài khoản, phiên bản hoặc mã bài đã gửi');
  if(new URL(receipt.url).protocol!=='https:')throw new Problem(400,'URL bài đăng phải dùng HTTPS');
  if(a.status==='published')return {ok:true,alreadyPublished:true};
  await cx.query("UPDATE publication_attempts SET status='published',published_url=?,response=?,error=NULL,checked_at=NOW(3) WHERE id=?",[receipt.url,JSON.stringify(receipt),a.id]);await projection(cx,id);return {ok:true};
 });
}
let syncInFlight:Promise<any>|undefined,lastSync=0;
export async function syncPublications(manual=false){
 if(syncInFlight)return syncInFlight;if(Date.now()-lastSync<300000)return {checked:false,nextCheckAt:new Date(lastSync+300000).toISOString()};
 syncInFlight=(async()=>{
  const attempts=await rows<any>("SELECT * FROM publication_attempts WHERE remote_post_id IS NOT NULL AND status IN ('scheduled','uncertain','failed')"+(manual?'':" AND scheduled_at<=NOW(3) AND (checked_at IS NULL OR checked_at<=DATE_SUB(NOW(3),INTERVAL 5 MINUTE))")+' ORDER BY scheduled_at');if(!attempts.length)return {checked:true,count:0};
  const config=await getEcosystemConfig();lastSync=Date.now();
  if(attempts.some(a=>a.target?.provider!==bufferEndpoint))throw new Problem(409,'Lịch không thuộc Buffer; không tự chuyển nhà cung cấp');
  let posts:Awaited<ReturnType<typeof remotePosts>>;
  try{posts=await bufferPostsByIds(config,attempts.map(a=>a.remote_post_id));}catch(error){await db.query("UPDATE publication_attempts SET error=?,checked_at=NOW(3) WHERE id IN (?) AND status<>'published'",['Chưa lấy được trạng thái từ Buffer; giữ kết quả trước và không gửi lại bài.',attempts.map(a=>a.id)]);throw error;}
  for(const a of attempts){
   const p=posts.find(p=>p.id===a.remote_post_id);
   if(p&&!samePost(a,p)){
    await transaction(async cx=>{await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[a.draft_id]);await cx.query("UPDATE publication_attempts SET status='uncertain',error=?,checked_at=NOW(3) WHERE id=? AND status<>'published'",['Thông tin bài trên Buffer không khớp lịch đã lưu; cần đối soát',a.id]);await projection(cx,a.draft_id);});continue;
   }
   if(p?.status==='sent'&&p.externalLink&&/^https:/.test(p.externalLink)&&p.schedulingType==='automatic'){
    await recordPublished(a.draft_id,{attemptId:a.id,revision:Number(a.revision),platform:a.target.platform,postId:p.id,url:p.externalLink,publishedAt:new Date().toISOString(),status:'published'});
   }else await transaction(async cx=>{
    await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[a.draft_id]);
    const validAutomatic=p?.schedulingType==='automatic';
    const status=p?.status==='error'?'failed':validAutomatic&&['scheduled','sending'].includes(p?.status||'')?'scheduled':'uncertain';
    const error=p?.status==='error'?'Buffer báo lỗi. Kiểm tra bài hiện có trong Buffer; không tạo bài mới để tránh trùng.':!p?'Chưa tìm thấy mã bài trong Buffer; cần đối soát.':status==='uncertain'?'Buffer chưa xác nhận bài tự đăng hoặc chưa trả URL bài đã đăng; cần đối soát.':null;
    await cx.query("UPDATE publication_attempts SET status=?,error=?,checked_at=NOW(3) WHERE id=? AND status<>'published'",[status,error,a.id]);await projection(cx,a.draft_id);
   });
  }return {checked:true,count:attempts.length};
 })().finally(()=>{syncInFlight=undefined;});return syncInFlight;
}
export async function resolvePublication(id:string,attempt:string,outcome:'scheduled'|'not-created',postId?:string,confirmed=false){
 if(!confirmed)throw new Problem(400,'Cần xác nhận đã kiểm tra đúng tài khoản trên Buffer');
 const [a]=await rows<any>("SELECT * FROM publication_attempts WHERE id=? AND draft_id=? AND status='uncertain'",[attempt,id]);if(!a||!a.target||!a.scheduled_at)throw new Problem(409,'Không có lượt đăng cần đối soát hoặc đây là lịch cũ thiếu thông tin tài khoản');
 const config=await getEcosystemConfig();if(a.target.provider!==bufferEndpoint)throw new Problem(409,'Sai nhà cung cấp của lịch cần đối soát');
 const posts=await remotePosts(config,[a]);
 if(outcome==='scheduled'){
  const p=posts.find(p=>p.id===postId);if(!p||!samePost(a,p))throw new Problem(409,'Mã lịch không khớp tài khoản, caption và thời gian đã gửi');
  if(!['scheduled','sending','sent'].includes(p.status)||p.schedulingType!=='automatic')throw new Problem(409,'Buffer chưa xác nhận lịch tự đăng này. Kiểm tra bản nháp/lỗi hoặc chế độ nhắc đăng tay trong Buffer.');
  await transaction(async cx=>{await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[id]);await cx.query("UPDATE publication_attempts SET remote_post_id=?,status='scheduled',error=NULL WHERE id=? AND status='uncertain'",[p.id,a.id]);await projection(cx,id);});
  if(p.status==='sent'&&p.externalLink&&/^https:/.test(p.externalLink))return recordPublished(id,{attemptId:a.id,revision:Number(a.revision),platform:a.target.platform,postId:p.id,url:p.externalLink,publishedAt:new Date().toISOString(),status:'published'});
  return {ok:true};
 }
 if(posts.some(p=>p.id===a.remote_post_id||samePost(a,p)))throw new Problem(409,'Buffer vẫn có bài hoặc lịch tương ứng. Không cho gửi lại.');
 await transaction(async cx=>{
  await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[id]);
  await cx.query("UPDATE publication_attempts SET status='failed',response=?,remote_post_id=NULL,error=? WHERE id=? AND status='uncertain'",[JSON.stringify({confirmedAbsentByOperator:true,previousPostId:a.remote_post_id}), 'Đã đối soát không có bài/lịch; có thể chọn lại giờ để gửi.',a.id]);await projection(cx,id);
 });return {ok:true};
}
export async function recoverPublicationAttempts(){
 await transaction(async cx=>{
  const affected=await rows<any>("SELECT DISTINCT draft_id FROM publication_attempts WHERE status IN ('preparing','sending')",[],cx);
  for(const a of affected){await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[a.draft_id]);
   await cx.query("UPDATE publication_attempts SET status=IF(status='sending','uncertain','failed'),error=IF(status='sending','Khởi động lại khi gửi; đối soát trước khi gửi lại','Dừng trước khi tạo lịch; có thể thử lại') WHERE draft_id=? AND status IN ('preparing','sending')",[a.draft_id]);await projection(cx,a.draft_id);}
 });
}
