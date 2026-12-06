import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import type {PoolConnection} from 'mysql2/promise';
import {db,rows,transaction,storage,Problem} from '../config/db';
import {emptyTelegramBrief,queueTelegram,telegramCustomerOrders} from '../models/telegram';
import {telegramCode,telegramOrderLabel,type TelegramBrief,type TelegramOrder,type TelegramCustomer,type TelegramAsset,type TelegramStatus} from '../../../../shared/telegram';
import {TelegramApi,TelegramApiError} from './telegramApi';
import {handleTelegramCare,maintainTelegramCare} from './telegramCare';
import {fileIdentity} from './artifacts';
import {RemoteTelegramApi,TelegramRemoteBridge} from './telegramRemote';
import {ensureTelegramConnection,telegramConnectionStatus,telegramSynced,stopTelegramConnection} from './telegramConnection';
import {EventEmitter} from 'node:events';

type Update={update_id:number;message?:any;callback_query?:any};
type Customer=TelegramCustomer&{conversation:{orderId:string;step:'platform'|'brief'|'assets'|'review'|'revision'|'support';revision?:number}|null};
import {platforms,keyboard,home,orderKeyboard,helpKeyboard,platformKeyboard,actions,attachments,welcome,help,platformPrompt,briefPrompt,assetPrompt,summary} from '../../../../shared/telegramUi';
const maxBytes=12*1024*1024;
let running=false,controller:AbortController|undefined,connected=false,lastError:string|null=null,api:TelegramApi|undefined;
let remoteSyncNow:(()=>Promise<void>)|undefined;
const workerEvents=new EventEmitter(),wakeWaiters=new Set<()=>void>();
function wakeBot(){for(const wake of wakeWaiters)wake();}
function waitForWake(ms:number,signal:AbortSignal){return new Promise<void>(resolve=>{
 const finish=()=>{clearTimeout(timer);wakeWaiters.delete(finish);signal.removeEventListener('abort',finish);resolve();};
 const timer=setTimeout(finish,ms);wakeWaiters.add(finish);signal.addEventListener('abort',finish,{once:true});if(signal.aborted)finish();
});}
export async function syncTelegramNow(){
 if(!process.env.TELEGRAM_BRIDGE_URL)throw new Problem(400,'MT Studio chưa cấu hình bot VPS.');
 startTelegramBot();wakeBot();
 if(!remoteSyncNow)await new Promise<void>((resolve,reject)=>{
  const finish=()=>{clearTimeout(timer);workerEvents.removeListener('ready',finish);resolve();};
  const timer=setTimeout(()=>{workerEvents.removeListener('ready',finish);reject(new Problem(503,lastError||'Chưa mở được đồng bộ đơn. Bấm thử lại sau.'));},40000);
  workerEvents.once('ready',finish);if(remoteSyncNow)finish();
 });
 await remoteSyncNow!();
 return {status:await telegramStatus(),message:'Đã lấy đơn và cập nhật dữ liệu Telegram.'};
}

function assetType(bytes:Buffer){
 if(bytes.subarray(0,5).toString()==='%PDF-')return {kind:'pdf' as const,ext:'pdf'};
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {kind:'image' as const,ext:'png'};
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return {kind:'image' as const,ext:'jpg'};
 if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return {kind:'image' as const,ext:'webp'};
 throw new TelegramApiError('Chỉ nhận ảnh JPG, PNG, WEBP hoặc tài liệu PDF.');
}
export async function telegramStatus():Promise<TelegramStatus>{
 const [state]=await rows<{username:string|null;last_poll:string|null;error:string|null}>('SELECT username,last_poll,error FROM telegram_state WHERE id=1');
 return {configured:!!(process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BRIDGE_URL),connected,username:state?.username||null,accessMode:'open',lastPoll:state?.last_poll||null,error:lastError||state?.error||null,...process.env.TELEGRAM_BRIDGE_URL?{vps:await telegramConnectionStatus()}:{}};
}
export function telegramClient(){if(!api)throw new Problem(503,'Bot chưa kết nối. Kiểm tra token và trạng thái bot trước.');return api;}

async function incomingAsset(update:Update,client:TelegramApi):Promise<TelegramAsset|undefined>{
 const message=update.message,file=message?.document||message?.photo?.at(-1);if(!file)return;
 const [customer]=await rows<Customer>('SELECT * FROM telegram_customers WHERE user_id=?',[String(message.from.id)]);
 if(!customer||customer.access==='blocked'||!customer.conversation)return;
 const [order]=await rows<TelegramOrder>("SELECT * FROM telegram_orders WHERE id=? AND customer_id=? AND status='draft'",[customer.conversation.orderId,customer.user_id]);
 if(!order||!order.brief.channel)return;
 if(order.brief.assets.length>=10)throw new TelegramApiError('Đã đủ 10 tệp. Bấm “Tiếp tục” để kiểm tra yêu cầu.');
 if(file.file_size>maxBytes)throw new TelegramApiError('Tệp quá lớn. Tối đa 12 MB mỗi tệp.');
 const bytes=await client.download(file.file_id,maxBytes,controller?.signal),type=assetType(bytes);
 const name='telegram-'+update.update_id+'-'+String(message.from.id)+'.'+type.ext;
 await mkdir(path.join(storage,'uploads'),{recursive:true});
 await writeFile(path.join(storage,'uploads',name),bytes);
 return {label:String(message.document?.file_name||'Ảnh '+(order.brief.assets.length+1)).replace(/[\r\n]/g,' ').slice(0,200),media:'/media/uploads/'+name,kind:type.kind,bytes:bytes.length};
}
export async function processTelegramUpdate(update:Update,client:TelegramApi){
 if(!Number.isSafeInteger(update.update_id)||update.update_id<0)return;
 if((await rows('SELECT update_id FROM telegram_updates WHERE update_id=?',[update.update_id])).length)return;
 const event=update.callback_query||update.message,from=event?.from;
 const chat=update.callback_query?.message?.chat||update.message?.chat;
 if(!from||from.is_bot||chat?.type!=='private'||String(chat.id)!==String(from.id)){
  await db.query('INSERT IGNORE INTO telegram_updates(update_id) VALUES (?)',[update.update_id]);return;
 }
 let asset:TelegramAsset|undefined,assetError:string|undefined;
 try{asset=await incomingAsset(update,client);}catch(error){assetError=error instanceof TelegramApiError?error.message:'Chưa nhận được tệp. Hãy gửi lại tư liệu.';}
 await transaction(async cx=>{
  const [seen]=await rows('SELECT update_id FROM telegram_updates WHERE update_id=?',[update.update_id],cx);if(seen)return;
  await cx.query('INSERT INTO telegram_updates(update_id) VALUES (?)',[update.update_id]);
  const userId=String(from.id),chatId=String(chat.id),name=[from.first_name,from.last_name].filter(Boolean).join(' ').slice(0,240)||'Khách Telegram';
  await cx.query("INSERT INTO telegram_customers(user_id,chat_id,name,username,access) VALUES (?,?,?,?,'allowed') ON DUPLICATE KEY UPDATE chat_id=VALUES(chat_id),name=VALUES(name),username=VALUES(username),access=IF(access='pending','allowed',access)",[userId,chatId,name,from.username||null]);
  const [customer]=await rows<Customer>('SELECT * FROM telegram_customers WHERE user_id=? FOR UPDATE',[userId],cx);
  const reply=(text:string,markup?:Record<string,unknown>)=>queueTelegram(cx,chatId,{text,...(markup?{reply_markup:markup}:{})});
  if(customer.access==='blocked'){
   await reply('Tài khoản này đang bị Studio chặn.');return;
  }
  const text=String(update.message?.text||''),callback=String(update.callback_query?.data||'');
  const command=text.split(/\s/)[0].split('@')[0];
  if(command==='/start'||callback==='menu')return reply(welcome,keyboard);
  if(command==='/help'||callback==='help')return reply(help,helpKeyboard(customer));
  if(command==='/orders'||callback==='orders'){
   const orders=await telegramCustomerOrders(userId,cx);
   return reply(orders.length?'📦 Đơn của bạn\n\n'+orders.map(o=>telegramCode(o)+' · '+telegramOrderLabel(o)+(o.job_status==='running'?' · '+o.progress+'%':'')).join('\n')+'\n\nBấm tên đơn để duyệt, yêu cầu sửa hoặc tải file gốc.':'📦 Đơn của tôi\n\nBạn chưa gửi yêu cầu nào.'+(customer.conversation?' Yêu cầu đang nhập chưa được gửi; mở “Menu chính” → “Tạo yêu cầu video” để tiếp tục.':' Chọn “Tạo yêu cầu mới” bên dưới để bắt đầu.'),{inline_keyboard:[...orders.filter(o=>o.delivery_revision&&o.status==='approved').map(o=>[{text:'🎬 '+telegramCode(o)+' · Xem / Duyệt / Sửa',callback_data:'careview:'+o.id}]),...orderKeyboard.inline_keyboard]});
  }
  if(await handleTelegramCare({cx,userId,chatId,text,callback,updateId:update.update_id,conversation:customer.conversation,hasAttachment:!!(update.message?.document||update.message?.photo)}))return;
  if(command==='/new'||callback==='new'){
   if(customer.conversation){const [existing]=await rows<TelegramOrder>("SELECT * FROM telegram_orders WHERE id=? AND customer_id=? AND status='draft'",[customer.conversation.orderId,userId],cx);if(existing)return reply('📝 '+telegramCode(existing)+' đang nhập, chưa gửi tới Studio.\n\nBạn có thể tiếp tục đúng bước đang làm hoặc hủy yêu cầu này.',{inline_keyboard:[[{text:'▶️ Tiếp tục yêu cầu đang nhập',callback_data:'resume:'+existing.id}],[{text:'🗑 Hủy yêu cầu',callback_data:'cancel:'+existing.id},home]]});}
   const id=crypto.randomUUID(),brief=emptyTelegramBrief();
   await cx.query('INSERT INTO telegram_orders(id,customer_id,brief) VALUES (?,?,?)',[id,userId,JSON.stringify(brief)]);
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:id,step:'platform'}),userId]);
   return reply(platformPrompt,platformKeyboard(id));
  }
  if(callback.startsWith('received:')){
   const [,id,revision]=callback.split(':');
   const [order]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? AND customer_id=? FOR UPDATE',[id,userId],cx);
   if(order&&String(order.delivery_revision)===revision&&['sending','uncertain','sent'].includes(order.delivery_state)){
    await cx.query("UPDATE telegram_orders SET delivery_state='sent',delivery_message_id=COALESCE(delivery_message_id,?),delivery_error=NULL,delivered_at=COALESCE(delivered_at,CURRENT_TIMESTAMP) WHERE id=?",[update.callback_query.message.message_id,id]);
    return reply('✅ Đã ghi nhận bạn nhận video '+telegramCode(order)+'. Cảm ơn bạn!',keyboard);
   }
   return reply('Không tìm thấy bản giao video này.',keyboard);
  }
  const [action,callbackId]=callback.split(':');
  const id=callbackId||customer.conversation?.orderId;
  if(!id)return reply('Chọn “Tạo yêu cầu video” để bắt đầu. Studio sẽ hướng dẫn từng bước.',keyboard);
  const [order]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? AND customer_id=? FOR UPDATE',[id,userId],cx);
  if(!order)return reply('Không tìm thấy yêu cầu của bạn.',keyboard);
  if(order.status!=='draft')return reply(telegramCode(order)+' đã được gửi. Chọn “Đơn của tôi” để xem tiến độ.',keyboard);
  if(action==='cancel'||command==='/cancel'){
   await cx.query("UPDATE telegram_orders SET status='cancelled' WHERE id=?",[id]);
   await cx.query('UPDATE telegram_customers SET conversation=NULL WHERE user_id=?',[userId]);
   return reply('Đã hủy '+telegramCode(order)+'.',keyboard);
  }
  if(action==='platforms'){
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:id,step:'platform'}),userId]);
   return reply(platformPrompt,platformKeyboard(id));
  }
  const choosing=customer.conversation?.orderId===id&&customer.conversation.step==='platform';
  const choice=action==='platform'?callback.split(':')[2]:choosing?text.trim():undefined;
  const platform=platforms.find(p=>p.toLowerCase()===choice?.toLowerCase());
  if(platform){
   order.brief.channel=platform;
   const nextStep=order.brief.text.trim()?'assets':'brief';
   await cx.query('UPDATE telegram_orders SET brief=? WHERE id=?',[JSON.stringify(order.brief),id]);
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:id,step:nextStep}),userId]);
   return reply('✅ Nền tảng đăng: '+platform+'\n\n'+(nextStep==='assets'?'Nội dung và tư liệu đã nhập được giữ lại.\n\n'+assetPrompt:briefPrompt),nextStep==='assets'?attachments(id):{inline_keyboard:[[{text:'Đổi nền tảng',callback_data:'platforms:'+id},{text:'Hủy yêu cầu',callback_data:'cancel:'+id}]]});
  }
  if(!order.brief.channel||choosing||action==='platform'){
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:id,step:'platform'}),userId]);
   if(text.trim()&&!text.startsWith('/')){
    const combined=(order.brief.text+'\n'+text.trim()).trim();
    if(combined.length>60000)return reply('Nội dung quá dài, chưa lưu tin nhắn này. Tối đa 60.000 ký tự cho nội dung của một yêu cầu.\n\n'+platformPrompt,platformKeyboard(id));
    order.brief.text=combined;await cx.query('UPDATE telegram_orders SET brief=? WHERE id=?',[JSON.stringify(order.brief),id]);
    return reply('Đã giữ nội dung bạn nhập. Hãy chọn nền tảng đăng trước khi tiếp tục.\n\n'+platformPrompt,platformKeyboard(id));
   }
   return reply(platformPrompt,platformKeyboard(id));
  }
  if(action==='resume'){
   const step=customer.conversation?.orderId===id?customer.conversation.step:'brief';
   if(step==='review')return reply(summary(order),actions(id));
   if(step==='assets')return reply(assetPrompt,attachments(id));
   return reply('📱 Nền tảng đăng: '+order.brief.channel+'\n\n'+briefPrompt,{inline_keyboard:[[{text:'Đổi nền tảng',callback_data:'platforms:'+id},{text:'Hủy yêu cầu',callback_data:'cancel:'+id}]]});
  }
  if(action==='edit'){
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:id,step:'brief'}),userId]);
   return reply('✏️ Gửi lại toàn bộ nội dung thay thế trong một tin nhắn. Nền tảng '+order.brief.channel+' và các tệp đã thêm được giữ lại.\n\n'+briefPrompt,{inline_keyboard:[[{text:'Hủy yêu cầu',callback_data:'cancel:'+id}]]});
  }
  if(action==='submit'){
   if(!order.brief.text.trim())return reply('Bạn chưa nhập nội dung. Hãy gửi yêu cầu bằng chữ trước.');
   await cx.query("UPDATE telegram_orders SET status='pending' WHERE id=?",[id]);
   await cx.query('UPDATE telegram_customers SET conversation=NULL WHERE user_id=?',[userId]);
   return reply('📥 Đã nhận '+telegramCode(order)+'!\n\nYêu cầu đang chờ Studio duyệt. Chưa có video nào được tạo ở bước này. Bạn sẽ được báo khi đơn được nhận.',keyboard);
  }
  if(action==='review'){
   if(!order.brief.text.trim())return reply(briefPrompt,{inline_keyboard:[[{text:'Hủy yêu cầu',callback_data:'cancel:'+id}]]});
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:id,step:'review'}),userId]);
   return reply(summary(order),actions(id));
  }
  if(assetError)return reply(assetError,attachments(id));
  if(asset){
   if(order.brief.assets.length>=10)return reply('Đã đủ 10 tệp. Bấm “Tiếp tục” để kiểm tra.',attachments(id));
   order.brief.assets.push(asset);
   const caption=String(update.message?.caption||'').trim();if(caption)order.brief.text=(order.brief.text+'\n'+caption).trim();
   if(order.brief.text.length>60000)return reply('Nội dung và chú thích quá dài. Hãy rút gọn nội dung hoặc gửi tệp không kèm chú thích.',attachments(id));
   await cx.query('UPDATE telegram_orders SET brief=? WHERE id=?',[JSON.stringify(order.brief),id]);
   return reply('📎 Đã nhận '+order.brief.assets.length+'/10 tệp.\n'+asset.label+'\n\nGửi thêm ảnh/PDF hoặc bấm “Tiếp tục”.',attachments(id));
  }
  if(text.trim()){
   if(text.startsWith('/'))return reply('Chọn một mục trong menu hoặc dùng /new, /orders, /help, /cancel.',keyboard);
   if(customer.conversation?.step==='brief')order.brief.text=text.trim();
   else order.brief.text=(order.brief.text+'\n'+text.trim()).trim();
   if(order.brief.text.length>60000)return reply('Nội dung quá dài. Hãy rút gọn còn tối đa 60.000 ký tự.');
   await cx.query('UPDATE telegram_orders SET brief=? WHERE id=?',[JSON.stringify(order.brief),id]);
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:id,step:'assets'}),userId]);
   return reply(assetPrompt,attachments(id));
  }
  return reply('Mình nhận nội dung bằng chữ, ảnh JPG/PNG/WEBP hoặc PDF. Hãy gửi lại theo một trong các định dạng này.',attachments(id));
 });
 if(update.callback_query)await client.call('answerCallbackQuery',{callback_query_id:update.callback_query.id}).catch(()=>{});
}

const chatNext=new Map<string,number>();
export async function flushTelegramOutbox(client:TelegramApi){
 const pending=await rows<{id:number;chat_id:string;payload:Record<string,unknown>}>('SELECT id,chat_id,payload FROM telegram_outbox WHERE status=\'pending\' ORDER BY id LIMIT 8');
 for(const item of pending){
  if((chatNext.get(item.chat_id)||0)>Date.now())continue;
  const [claimed]=await db.query<import('mysql2').ResultSetHeader>("UPDATE telegram_outbox SET status='sending' WHERE id=? AND status='pending'",[item.id]);if(!claimed.affectedRows)continue;
  try{
   if(item.payload.method==='sendDocument'){
    const file=String(item.payload.file),root=path.resolve(storage,'exports')+path.sep;
    if(!path.resolve(file).toLowerCase().startsWith(root.toLowerCase())||await fileIdentity(file)!==item.payload.hash)throw new Problem(409,'MP4 gốc đã thay đổi; chưa gửi tệp.');
    await client.sendDocument(item.chat_id,file,String(item.payload.caption));
   }else await client.call('sendMessage',{...item.payload,chat_id:item.chat_id});
   await db.query("UPDATE telegram_outbox SET status='sent',error=NULL WHERE id=?",[item.id]);
  }
  catch(error){const e=error as TelegramApiError;if(e.retryAfter){await db.query("UPDATE telegram_outbox SET status='pending',error=? WHERE id=?",[e.message,item.id]);chatNext.set(item.chat_id,Date.now()+(e.retryAfter+1)*1000);continue;}await db.query('UPDATE telegram_outbox SET status=?,error=? WHERE id=?',[e.ambiguous?'uncertain':'failed',e.message,item.id]);}
  chatNext.set(item.chat_id,Date.now()+1100);
 }
}
async function notifyProduction(){
 await transaction(async cx=>{
  const orders=await rows<TelegramOrder&{chat_id:string;notified_status:string|null}>(`SELECT o.*,c.chat_id,j.status job_status FROM telegram_orders o JOIN telegram_customers c ON c.user_id=o.customer_id
   JOIN jobs j ON j.draft_id=o.draft_id WHERE o.status='approved' AND c.access='allowed' AND o.delivery_state<>'sent' AND j.status IN ('done','failed') FOR UPDATE`,[],cx);
  for(const order of orders){if(order.notified_status===order.job_status)continue;
   await queueTelegram(cx,order.chat_id,{text:order.job_status==='done'?'🎞 '+telegramCode(order)+' đã dựng xong và đang chờ Studio kiểm tra, gửi video cho bạn.':'🛠 '+telegramCode(order)+' đang cần Studio xử lý thêm. Yêu cầu và tư liệu của bạn vẫn được giữ.'});
   await cx.query('UPDATE telegram_orders SET notified_status=? WHERE id=?',[order.job_status,order.id]);
  }
 });
}
async function runRemoteBot(signal:AbortSignal,lock:PoolConnection){
 const client=new RemoteTelegramApi(process.env.TELEGRAM_BRIDGE_URL!,process.env.TELEGRAM_BRIDGE_KEY||''),bridge=new TelegramRemoteBridge(client);
 await ensureTelegramConnection();
 await bridge.connect();
 await db.query("UPDATE telegram_orders SET delivery_state='uncertain',delivery_error='Khởi động lại trong lúc gửi. Kiểm tra chat trước khi gửi lại.' WHERE delivery_state='sending'");
 await db.query("UPDATE telegram_outbox SET status='uncertain',error='Khởi động lại trong lúc gửi' WHERE status='sending'");
 await db.query("UPDATE telegram_edits e JOIN telegram_orders o ON o.id=e.order_id SET e.status=IF(o.delivery_state='sent' AND o.delivery_revision=e.result_revision,'done','failed'),e.error=IF(o.delivery_state='sent' AND o.delivery_revision=e.result_revision,NULL,'Khởi động lại trong lúc giao; kiểm tra chat trước khi gửi lại.') WHERE e.status='delivering'");
 api=client;connected=true;lastError=null;let lastNotify=0,inFlight:Promise<void>|undefined;
 const cycle=()=>{
  if(inFlight)return inFlight;
  inFlight=(async()=>{
   await lock.query('SELECT 1');await ensureTelegramConnection();
   await bridge.pull();await bridge.sync();
   await flushTelegramOutbox(client);
   void maintainTelegramCare(client).catch(()=>console.warn('Telegram: chưa hoàn tất kiểm tra yêu cầu sửa, sẽ kiểm tra lại.'));
   if(Date.now()-lastNotify>10000){await notifyProduction();lastNotify=Date.now();}
   lastError=null;telegramSynced();
  })().finally(()=>{inFlight=undefined;});return inFlight;
 };
 remoteSyncNow=cycle;workerEvents.emit('ready');
 try{while(!signal.aborted){
  try{await cycle();}catch(error){lastError=error instanceof TelegramApiError||error instanceof Problem?error.message:'Chưa đồng bộ được với VPS. Đơn đã lưu vẫn được giữ.';await db.query('UPDATE telegram_state SET error=? WHERE id=1',[lastError]).catch(()=>{});}
  await waitForWake(3000,signal);
 }}finally{if(remoteSyncNow===cycle)remoteSyncNow=undefined;}
}
async function runBot(signal:AbortSignal){
 let lock:PoolConnection|undefined;
 try{
  lock=await db.getConnection();const [held]=await rows<{ok:number}>('SELECT GET_LOCK(?,0) ok',['studio-telegram-poll'],lock);
  if(!held.ok)throw Error('Một tiến trình khác đang chạy bot Telegram.');
  if(process.env.TELEGRAM_BRIDGE_URL){await runRemoteBot(signal,lock);return;}
  if((await rows('SELECT id FROM telegram_remote_state WHERE id=1')).length)throw new Problem(409,'Bot đã chuyển sang VPS. Giữ TELEGRAM_BRIDGE_URL và khóa ghép nối để tránh hai nơi cùng nhận Telegram.');
  const client=new TelegramApi(process.env.TELEGRAM_BOT_TOKEN!);
  const me=await client.call<{id:number;username:string}>('getMe');
  const hook=await client.call<{url:string}>('getWebhookInfo');if(hook.url)throw Error('Bot đang có webhook. Hãy tắt kết nối bot cũ trước khi dùng long polling của MT Studio.');
  const [state]=await rows<{bot_id:string|null;next_update:number}>('SELECT bot_id,next_update FROM telegram_state WHERE id=1');
  if(state.bot_id&&state.bot_id!==String(me.id))throw Error('Token thuộc bot khác với dữ liệu Telegram hiện tại. Không tự chuyển hoặc bỏ qua đơn cũ.');
  await db.query('UPDATE telegram_state SET bot_id=?,username=?,error=NULL WHERE id=1',[String(me.id),me.username]);
  await db.query("UPDATE telegram_orders SET delivery_state='uncertain',delivery_error='Kết nối đã khởi động lại khi đang gửi. Kiểm tra khách đã nhận trước khi gửi lại.' WHERE delivery_state='sending'");
  await db.query("UPDATE telegram_outbox SET status='uncertain',error='Khởi động lại trong lúc gửi thông báo' WHERE status='sending'");
  await db.query("UPDATE telegram_edits e JOIN telegram_orders o ON o.id=e.order_id SET e.status=IF(o.delivery_state='sent' AND o.delivery_revision=e.result_revision,'done','failed'),e.error=IF(o.delivery_state='sent' AND o.delivery_revision=e.result_revision,NULL,'Khởi động lại trong lúc giao; kiểm tra khách đã nhận trước khi gửi lại.') WHERE e.status='delivering'");
  await client.call('setMyCommands',{commands:[{command:'start',description:'Menu MT Studio'},{command:'new',description:'Tạo yêu cầu video'},{command:'orders',description:'Đơn của tôi'},{command:'help',description:'Hướng dẫn gửi yêu cầu'},{command:'cancel',description:'Hủy yêu cầu đang nhập'}]});
  api=client;connected=true;lastError=null;let next=Number(state.next_update),lastNotify=0;
  while(!signal.aborted){
   // Losing this connection also loses the singleton lock. Stop polling immediately.
   await lock.query('SELECT 1');
   try{
    await flushTelegramOutbox(client);
    void maintainTelegramCare(client).catch(()=>console.warn('Telegram: chưa hoàn tất kiểm tra yêu cầu sửa, sẽ kiểm tra lại.'));
    if(Date.now()-lastNotify>10000){await notifyProduction();lastNotify=Date.now();}
    const updates=await client.call<Update[]>('getUpdates',{offset:next,timeout:3,limit:50,allowed_updates:['message','callback_query']},15000,signal);
    for(const update of updates){await processTelegramUpdate(update,client);next=Math.max(next,update.update_id+1);await db.query('UPDATE telegram_state SET next_update=?,last_poll=CURRENT_TIMESTAMP,error=NULL WHERE id=1',[next]);}
    await db.query('UPDATE telegram_state SET last_poll=CURRENT_TIMESTAMP,error=NULL WHERE id=1');lastError=null;
   }catch(error){if(signal.aborted)break;lastError=error instanceof TelegramApiError||error instanceof Problem?error.message:'Bot tạm mất kết nối. Đơn đã lưu không bị bỏ qua.';await db.query('UPDATE telegram_state SET error=? WHERE id=1',[lastError]).catch(()=>{});await new Promise(resolve=>setTimeout(resolve,3000));}
  }
 }catch(error){lastError=error instanceof Error?error.message:'Chưa khởi động được bot';await db.query('UPDATE telegram_state SET error=? WHERE id=1',[lastError]).catch(()=>{});console.error('Telegram: '+lastError);}
 finally{connected=false;api=undefined;if(lock){await lock.query('SELECT RELEASE_LOCK(?)',['studio-telegram-poll']).catch(()=>{});lock.release();}}
}
export function startTelegramBot(){
 if(running||!(process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BRIDGE_URL))return;
 running=true;controller=new AbortController();const signal=controller.signal;
 void (async()=>{try{while(!signal.aborted){await runBot(signal);if(signal.aborted)break;await waitForWake(15000,signal);}}finally{running=false;}})();
}
export function stopTelegramBot(){controller?.abort();stopTelegramConnection();}
