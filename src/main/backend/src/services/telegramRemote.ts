import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {db,rows,storage,transaction,Problem} from '../config/db';
import {TelegramApi,TelegramApiError} from './telegramApi';
import {handleTelegramCare} from './telegramCare';
import {telegramOrder} from '../models/telegram';
import type {TelegramOrder} from '../../../../shared/telegram';
import type {RemoteEvent,RemoteSync,RemoteOrderState} from '../../../../shared/telegramRemote';
import {remoteCustomerSchema,remoteOrderSchema,remoteCareSchema} from './telegramRemoteSchemas';

export class RemoteTelegramApi extends TelegramApi {
 readonly url:string;
 constructor(url:string,private key:string){super('remote');const parsed=new URL(url);if(parsed.protocol!=='http:'||!['127.0.0.1','localhost'].includes(parsed.hostname)||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)throw new Problem(500,'TELEGRAM_BRIDGE_URL phải là HTTP loopback qua đường hầm SSH.');this.url=parsed.origin;if(key.length<40)throw new Problem(500,'Thiếu khóa ghép nối TELEGRAM_BRIDGE_KEY.');}
 async request<T=any>(route:string,body?:unknown,timeout=20000,signal?:AbortSignal):Promise<T>{
  let response:Response;
  try{response=await fetch(this.url+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout)});}
  catch{throw new TelegramApiError('Chưa kết nối được VPS nhận đơn. Kiểm tra đường hầm SSH; đơn trên VPS vẫn được giữ.',true);}
  let value:any;try{value=await response.json();}catch{throw new TelegramApiError('VPS trả phản hồi chưa xác định.',true);}
  if(!response.ok)throw new TelegramApiError(String(value.error||'VPS HTTP '+response.status),!!value.ambiguous,value.retryAfter);
  return value;
 }
 override async call<T=any>(method:string,body:Record<string,unknown>|FormData={},timeout=15000,signal?:AbortSignal):Promise<T>{
  if(method!=='sendMessage'||body instanceof FormData)throw new TelegramApiError('Phương thức này do gateway Telegram quản lý.');
  return (await this.request<{result:T}>('/command',{id:crypto.randomUUID(),method,body},Math.max(timeout,25000),signal)).result;
 }
 async upload(file:string){
  const bytes=await readFile(file);if(!bytes.length||bytes.length>50*1024*1024)throw new TelegramApiError('Tệp rỗng hoặc vượt giới hạn 50 MB.');
  const hash=createHash('sha256').update(bytes).digest('hex');
  let response:Response;try{response=await fetch(this.url+'/files/'+hash,{method:'PUT',headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/octet-stream'},body:bytes,signal:AbortSignal.timeout(180000)});}catch{throw new TelegramApiError('Chưa đồng bộ được tệp lên VPS. Kiểm tra đường hầm SSH.');}
  if(!response.ok)throw new TelegramApiError('VPS chưa nhận được tệp. Kiểm tra dung lượng lưu trữ và kết nối.');return hash;
 }
 async fetchAsset(asset:{hash?:string;bytes:number;media:string}){
  if(!asset.hash)throw new Problem(409,'Tư liệu trên VPS thiếu mã kiểm tra. Chưa nhập đơn.');
  const target=path.resolve(storage,'uploads',path.basename(asset.media)),root=path.resolve(storage,'uploads')+path.sep;
  if(!target.startsWith(root))throw new Problem(400,'Đường dẫn tư liệu không hợp lệ.');
  try{const existing=await readFile(target);if(existing.length===asset.bytes&&createHash('sha256').update(existing).digest('hex')===asset.hash)return;}catch{}
  const response=await fetch(this.url+'/files/'+asset.hash,{headers:{Authorization:'Bearer '+this.key},signal:AbortSignal.timeout(60000)});
  if(!response.ok||!response.body)throw new Problem(503,'Chưa tải được tư liệu từ VPS. Đơn vẫn được giữ để đồng bộ lại.');
  const chunks:Uint8Array[]=[];let size=0;const reader=response.body.getReader();
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>12*1024*1024){await reader.cancel();throw new Problem(413,'Tư liệu vượt giới hạn.');}chunks.push(part.value);}
  const bytes=Buffer.concat(chunks);if(size!==asset.bytes||createHash('sha256').update(bytes).digest('hex')!==asset.hash)throw new Problem(409,'Tư liệu nhận về không khớp; chưa nhập đơn.');
  await mkdir(path.dirname(target),{recursive:true});await writeFile(target,bytes);
 }
 override async sendVideo(chatId:string,file:string,caption:string,markup:Record<string,unknown>,video?:{width:number;height:number;seconds:number}){
  const hash=await this.upload(file);
  const buttons=(markup as {inline_keyboard?:{callback_data?:string}[][]}).inline_keyboard?.flat()||[];
  const match=buttons.map(b=>b.callback_data?.match(/^approve:([a-f\d-]{36}):(\d+)$/i)).find(Boolean);
  const delivery=match?{orderId:match[1],revision:Number(match[2])}:undefined;
  return (await this.request<{result:{message_id:number}}>('/command',{id:crypto.randomUUID(),method:'sendVideo',file:hash,body:{chat_id:chatId,caption,reply_markup:markup,video,delivery}},200000)).result;
 }
 override async sendDocument(chatId:string,file:string,caption:string){
  const hash=await this.upload(file);
  return (await this.request<{result:{message_id:number}}>('/command',{id:crypto.randomUUID(),method:'sendDocument',file:hash,body:{chat_id:chatId,caption}},200000)).result;
 }
}

export interface RemoteHealth {id:string;botId:string;username:string;activated:boolean;lastPoll:string|null;error:string|null;uncertain:number}
export class TelegramRemoteBridge {
 health?:RemoteHealth;
 private sent=new Map<string,string>();
 private cursor?:Date;
 private snapshotAt?:Date;
 constructor(readonly client:RemoteTelegramApi){}
 async connect(){
  const health=await this.client.request<RemoteHealth>('/health');
  if(!/^[a-f\d-]{36}$/i.test(health.id)||!/^\d+$/.test(health.botId))throw new Problem(409,'Thông tin gateway không hợp lệ.');
  const [remote]=await rows<{gateway_id:string;event_id:number}>('SELECT * FROM telegram_remote_state WHERE id=1');
  if(remote&&remote.gateway_id!==health.id)throw new Problem(409,'VPS đang dùng kho dữ liệu khác. Khôi phục data cũ trước; không tự bỏ qua đơn.');
  const [local]=await rows<{bot_id:string|null;next_update:number}>('SELECT bot_id,next_update FROM telegram_state WHERE id=1');
  if(local.bot_id&&local.bot_id!==health.botId)throw new Problem(409,'VPS đang kết nối bot khác.');
  // Pin the instance before activating it: activation may succeed even if its HTTP reply is lost.
  if(!remote){if(health.activated)throw new Problem(409,'Gateway đã ghép nối với máy khác; không tự nhập lại hoặc ghi đè đơn.');await db.query('INSERT INTO telegram_remote_state(id,gateway_id) VALUES (1,?)',[health.id]);}
  this.health=health;
  if(!health.activated){
   const snapshot=await this.snapshot(true);snapshot.botId=health.botId;snapshot.nextUpdate=Number(local.next_update);
   await this.client.request('/activate',{snapshot,ack:Number(remote?.event_id||0)},200000);health.activated=true;
  }
  await db.query('UPDATE telegram_state SET bot_id=?,username=?,error=NULL WHERE id=1',[health.botId,health.username]);
 }
 async ingest(event:RemoteEvent){
  if(!Number.isSafeInteger(event.id)||event.id<1)throw new Problem(409,'Số thứ tự đồng bộ không hợp lệ.');
  const gateway=this.health!.id;
  if((await rows('SELECT event_id FROM telegram_remote_events WHERE gateway_id=? AND event_id=?',[gateway,event.id])).length)return;
  let customer:any,order:any,care:any;
  if(event.kind==='customer')customer=remoteCustomerSchema.parse(event.payload);
  else if(event.kind==='order'){
   order=remoteOrderSchema.parse(event.payload);if(!['pending','cancelled'].includes(order.status))throw new Problem(409,'VPS gửi trạng thái nhập đơn không hợp lệ.');
   for(const asset of order.brief.assets)await this.client.fetchAsset(asset);
  }else if(event.kind==='care')care=remoteCareSchema.parse(event.payload);
  else throw new Problem(409,'Loại sự kiện đồng bộ không hợp lệ.');
  await transaction(async cx=>{
   if((await rows('SELECT event_id FROM telegram_remote_events WHERE gateway_id=? AND event_id=?',[gateway,event.id],cx)).length)return;
   if(customer){
    // New contacts can submit immediately; a Studio block/profile stays local.
    await cx.query("INSERT INTO telegram_customers(user_id,chat_id,name,username,access) VALUES (?,?,?,?,'allowed') ON DUPLICATE KEY UPDATE chat_id=VALUES(chat_id),name=VALUES(name),username=VALUES(username),access=IF(access='pending','allowed',access)",[customer.user_id,customer.chat_id,customer.name,customer.username]);
   }
   if(order){
    const [existing]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? FOR UPDATE',[order.id],cx);
    if(existing&&(existing.customer_id!==order.customer_id||Number(existing.number)!==order.number))throw new Problem(409,'Mã đơn trên VPS xung đột với dữ liệu máy.');
    if(!existing)await cx.query('INSERT INTO telegram_orders(id,number,customer_id,status,brief,created) VALUES (?,?,?,?,?,?)',[order.id,order.number,order.customer_id,order.status,JSON.stringify(order.brief),new Date(order.created)]);
    else if(existing.status==='draft')await cx.query('UPDATE telegram_orders SET status=?,brief=? WHERE id=?',[order.status,JSON.stringify(order.brief),order.id]);
    else if(existing.status!==order.status)throw new Problem(409,'Không ghi đè đơn đã duyệt bằng nội dung nhập lại.');
    await cx.query('UPDATE telegram_customers SET conversation=NULL WHERE user_id=? AND JSON_UNQUOTE(JSON_EXTRACT(conversation,\'$.orderId\'))=?',[order.customer_id,order.id]);
   }
   if(care){
    const [c]=await rows<{chat_id:string;access:string}>('SELECT chat_id,access FROM telegram_customers WHERE user_id=?',[care.userId],cx);
    if(c?.access==='allowed'){
     if(care.action==='received'){
      await cx.query("UPDATE telegram_orders SET delivery_state='sent',delivery_message_id=COALESCE(delivery_message_id,?),delivery_error=NULL,delivered_at=COALESCE(delivered_at,CURRENT_TIMESTAMP) WHERE id=? AND customer_id=? AND delivery_revision=? AND delivery_state IN ('sending','uncertain','sent')",[care.messageId||null,care.orderId,care.userId,care.revision]);
     }else await handleTelegramCare({cx,userId:care.userId,chatId:c.chat_id,text:care.text,callback:care.action==='approve'?'approve:'+care.orderId+':'+care.revision:'',updateId:care.updateId,conversation:care.action==='approve'?null:{orderId:care.orderId,step:care.action,revision:care.revision},hasAttachment:false});
    }
   }
   await cx.query('INSERT INTO telegram_remote_events(gateway_id,event_id,kind) VALUES (?,?,?)',[gateway,event.id,event.kind]);
   await cx.query('UPDATE telegram_remote_state SET event_id=GREATEST(event_id,?) WHERE id=1',[event.id]);
   const touched=order?.id||care?.orderId;
   if(touched)await cx.query('UPDATE telegram_orders SET updated=CURRENT_TIMESTAMP WHERE id=?',[touched]);
  });
  const touched=order?.id||care?.orderId;if(touched)this.sent.delete('o'+touched);
 }
 async pull(){
  const {events}=await this.client.request<{events:RemoteEvent[]}>('/events');
  for(const event of events)await this.ingest(event);
  const [state]=await rows<{event_id:number}>('SELECT event_id FROM telegram_remote_state WHERE id=1');
  await this.client.request('/ack',{id:Number(state.event_id)});
 }
 async snapshot(bootstrap=false):Promise<RemoteSync>{
  const [clock]=await rows<{now:Date}>('SELECT UTC_TIMESTAMP(6) now');this.snapshotAt=new Date(clock.now);
  const since=!bootstrap&&this.cursor?new Date(this.cursor.getTime()-2000):null;
  const customers=await rows<any>('SELECT user_id,chat_id,name,username,access,conversation FROM telegram_customers'+(since?' WHERE updated>=?':''),since?[since]:[]);
  // Fetch bounded-size projection rows in three bulk queries, not full draft
  // timelines plus three additional queries for every historical order.
  const changed=since?`WITH changed AS (SELECT id FROM telegram_orders WHERE updated>=? UNION SELECT o.id FROM drafts d JOIN telegram_orders o ON o.draft_id=d.id WHERE d.updated_at>=? UNION SELECT o.id FROM jobs j JOIN telegram_orders o ON o.draft_id=j.draft_id WHERE j.updated_at>=? UNION SELECT order_id id FROM telegram_edits WHERE updated>=?) `:'';
  const heads=await rows<any>(changed+`SELECT o.id,o.number,o.customer_id,o.status,o.draft_id,o.delivery_state,o.delivery_revision,o.customer_approved_revision,
   d.output->>'$.id' revision,LEFT(COALESCE(d.output->>'$.caption',d.topic,''),180) title,j.status job_status,j.progress,
   (d.output IS NOT NULL AND d.published IS NULL AND d.output->'$.finalized' IS NULL AND JSON_LENGTH(d.output->'$.timeline.tracks.visual')>0 AND j.status NOT IN ('queued','running')) editable,
   (SELECT JSON_OBJECT('status',e.status,'error',e.error,'created',e.created) FROM telegram_edits e WHERE e.order_id=o.id ORDER BY e.created DESC LIMIT 1) last_edit
   ${bootstrap?',o.brief,o.created':''} FROM telegram_orders o ${since?'JOIN changed c ON c.id=o.id':''} LEFT JOIN drafts d ON d.id=o.draft_id LEFT JOIN jobs j ON j.draft_id=d.id ORDER BY o.number`,since?[since,since,since,since]:[]);
  const archives=await rows<any>('SELECT a.order_id,a.revision,a.hash,a.width,a.height,a.seconds,a.caption FROM telegram_deliveries a JOIN telegram_orders o ON o.id=a.order_id AND o.delivery_revision=a.revision'+(heads.length?' WHERE o.id IN ('+heads.map(()=>'?').join(',')+')':' WHERE 1=0'),heads.map(o=>o.id));
  const archiveByOrder=new Map(archives.map(a=>[a.order_id,a]));
  const orders:RemoteOrderState[]=[];
  for(const o of heads){
   const state:RemoteOrderState={...o,number:Number(o.number),revision:o.revision?Number(o.revision):null,editable:!!o.editable,last_edit:typeof o.last_edit==='string'?JSON.parse(o.last_edit):o.last_edit};
   const archive=archiveByOrder.get(o.id);if(archive){const {order_id,...value}=archive;state.archive=value;}
   if(bootstrap){state.brief=structuredClone(o.brief);state.created=new Date(o.created).toISOString();
    for(const asset of state.brief!.assets){if(!/^\/media\/uploads\/[\w.-]+$/.test(asset.media))throw new Problem(409,'Tư liệu cũ có đường dẫn không hợp lệ.');asset.hash=await this.client.upload(path.join(storage,'uploads',path.basename(asset.media)));}
   }
   orders.push(state);
  }
  const [numbers]=await rows<{max:number}>('SELECT COALESCE(MAX(number),0) max FROM telegram_orders');
  return {customers,orders,maxNumber:Number(numbers.max),botId:this.health!.botId};
 }
 async sync(){
  const [state]=await rows<{event_id:number}>('SELECT event_id FROM telegram_remote_state WHERE id=1');
  const snapshot=await this.snapshot(),missing=new Set<string>(),acknowledged:[string,string][]=[];
  const changed=<T extends {id?:string;user_id?:string}>(kind:string,items:T[])=>items.filter(item=>this.sent.get(kind+String(item.id||item.user_id))!==JSON.stringify(item));
  const customers=changed('c',snapshot.customers),orders=changed('o',snapshot.orders);
  for(let offset=0;offset<Math.max(customers.length,orders.length,1);offset+=100){
   const page={...snapshot,customers:customers.slice(offset,offset+100),orders:orders.slice(offset,offset+100)};
   const response=await this.client.request<{missing:string[]}>('/sync',{snapshot:page,ack:Number(state.event_id)});
   for(const hash of response.missing)missing.add(hash);
   for(const c of page.customers)acknowledged.push(['c'+c.user_id,JSON.stringify(c)]);for(const o of page.orders)acknowledged.push(['o'+o.id,JSON.stringify(o)]);
  }
  const response={missing:[...missing]};
  for(const hash of response.missing){
   if(!/^[a-f0-9]{64}$/.test(hash))throw new Problem(409,'Mã tệp gateway không hợp lệ.');
   const [file]=await rows<{file:string}>('SELECT file FROM telegram_deliveries WHERE hash=? LIMIT 1',[hash]);
   if(!file)continue;
   const target=path.resolve(file.file),root=path.resolve(storage,'exports')+path.sep;
   if(!target.toLowerCase().startsWith(root.toLowerCase()))throw new Problem(409,'Tệp giao nằm ngoài kho xuất.');
   const bytes=await readFile(target);if(createHash('sha256').update(bytes).digest('hex')!==hash)throw new Problem(409,'MP4 gốc đã thay đổi; chưa đồng bộ.');
   await this.client.upload(target);
  }
  for(const [key,value] of acknowledged){this.sent.delete(key);this.sent.set(key,value);}while(this.sent.size>5000)this.sent.delete(this.sent.keys().next().value!);
  this.cursor=this.snapshotAt;
  this.health=await this.client.request<RemoteHealth>('/health');
  if(this.health.error)throw new Problem(503,this.health.error);
  const error=this.health.uncertain?'VPS có '+this.health.uncertain+' lượt gửi lỗi/chưa xác định. Kiểm tra chat và nhật ký VPS trước khi gửi lại.':null;
  await db.query('UPDATE telegram_state SET last_poll=?,error=? WHERE id=1',[this.health.lastPoll?new Date(this.health.lastPoll):null,error]);
 }
}
