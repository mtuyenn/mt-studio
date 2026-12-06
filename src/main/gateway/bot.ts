import {createHash} from 'node:crypto';
import {writeFile,readFile,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import {GatewayStore} from './store';
import {TelegramApi,TelegramApiError} from '../backend/src/services/telegramApi';
import {defaultVoice} from '../../shared/voices';
import {telegramCode,telegramOrderLabel,telegramReviewKeyboard} from '../../shared/telegram';
import * as ui from '../../shared/telegramUi';
import type {RemoteSync,RemoteCare} from '../../shared/telegramRemote';

export class GatewayBot {
 constructor(readonly store:GatewayStore,readonly api:TelegramApi){}
 async saveFile(bytes:Buffer){
  const hash=createHash('sha256').update(bytes).digest('hex'),file=path.join(this.store.root,hash);
  const staging=file+'.'+crypto.randomUUID()+'.tmp';
  try{await writeFile(staging,bytes,{mode:0o600,flag:'wx'});await rename(staging,file);}finally{await rm(staging,{force:true});}
  this.store.db.prepare('INSERT INTO files VALUES (?,?,?) ON CONFLICT(hash) DO UPDATE SET file=excluded.file,bytes=excluded.bytes').run(hash,file,bytes.length);
  return hash;
 }
 file(hash:string){const row=this.store.db.prepare('SELECT file FROM files WHERE hash=?').get(hash);if(!row)throw new TelegramApiError('Chưa đồng bộ tệp gốc; chờ Studio kết nối lại.');return String(row.file);}
 async verifiedFile(hash:string){const file=this.file(hash);if(createHash('sha256').update(await readFile(file)).digest('hex')!==hash)throw new TelegramApiError('Tệp lưu trữ cần Studio kiểm tra lại.');return file;}
 sync(input:RemoteSync,ack:number,bootstrap=false){
  const s=this.store;
  return s.tx(()=>{
   const previous=s.get('botId');if(previous&&previous!==input.botId)throw Error('Bot ID không khớp dữ liệu đang lưu.');
   for(const incoming of input.customers){
    const c=s.customer(incoming.user_id);
    const access=incoming.access==='blocked'?'blocked':'allowed';
    s.saveCustomer(c?{...c,access}:{...incoming,access,conversation:bootstrap?incoming.conversation||null:null});
   }
   for(const incoming of input.orders){
    const o=s.order(incoming.id);
    if(o&&(o.customer_id!==incoming.customer_id||o.number!==incoming.number))throw Error('Mã đơn đồng bộ không khớp.');
    // The PC may have read events just before the customer submitted a new request.
    if(o&&((o._eventId||0)>ack||o.status==='draft'))continue;
    const merged={...o,...incoming};
    if(o?._delivered&&incoming.delivery_revision===o.delivery_revision&&incoming.delivery_state==='sending')merged.delivery_state='sent';
    if(!o&&!bootstrap&&!incoming.brief)continue;
    s.saveOrder(merged);
   }
   s.set('maxNumber',Math.max(Number(s.get('maxNumber')||0),input.maxNumber));
   s.set('pcSeen',new Date().toISOString());
   if(bootstrap){s.set('nextUpdate',input.nextUpdate||0);s.set('botId',input.botId);s.set('activated',true);}
   const hashes=input.orders.flatMap(o=>o.archive?[o.archive.hash]:[]);
   return {missing:[...new Set(hashes)].filter(hash=>!s.db.prepare('SELECT hash FROM files WHERE hash=?').get(hash))};
  });
 }
 async process(update:any){
  const s=this.store;if(!Number.isSafeInteger(update.update_id)||update.update_id<0||s.db.prepare('SELECT id FROM seen WHERE id=?').get(update.update_id))return;
  const event=update.callback_query||update.message,from=event?.from,chat=update.callback_query?.message?.chat||update.message?.chat;
  if(!from||from.is_bot||chat?.type!=='private'||String(chat.id)!==String(from.id)){s.db.prepare('INSERT OR IGNORE INTO seen VALUES (?)').run(update.update_id);return;}
  const userId=String(from.id),chatId=String(chat.id),text=String(update.message?.text||''),callback=String(update.callback_query?.data||'');
  let asset:any,assetError:string|undefined;
  const old=s.customer(userId),oldOrder=old?.conversation?s.order(old.conversation.orderId):null;
  const file=update.message?.document||update.message?.photo?.at(-1);
  if(file&&old?.access!=='blocked'&&oldOrder?.status==='draft'&&oldOrder.brief.channel){
   try{
    if(oldOrder.brief.assets.length>=10)throw Error('Đã đủ 10 tệp. Bấm Tiếp tục để kiểm tra.');
    if(file.file_size>12*1024*1024)throw Error('Tối đa 12 MB mỗi tệp.');
    const bytes=await this.api.download(file.file_id,12*1024*1024);
    let ext:string,kind='image';
    if(bytes.subarray(0,5).toString()==='%PDF-'){ext='pdf';kind='pdf';}
    else if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';
    else if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)ext='jpg';
    else if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')ext='webp';
    else throw Error('Chỉ nhận ảnh JPG, PNG, WEBP hoặc tài liệu PDF.');
    const hash=await this.saveFile(bytes);
    asset={label:String(update.message?.document?.file_name||'Ảnh '+(oldOrder.brief.assets.length+1)).replace(/[\r\n]/g,' ').slice(0,200),media:'/media/uploads/telegram-'+update.update_id+'-'+userId+'.'+ext,kind,bytes:bytes.length,hash};
   }catch(e){assetError=e instanceof Error?e.message:'Chưa nhận được tư liệu. Hãy gửi lại.';}
  }
  s.tx(()=>{
   if(s.db.prepare('SELECT id FROM seen WHERE id=?').get(update.update_id))return;
   s.db.prepare('INSERT INTO seen VALUES (?)').run(update.update_id);
   const name=[from.first_name,from.last_name].filter(Boolean).join(' ').slice(0,240)||'Khách Telegram';
   const c={...(s.customer(userId)||{user_id:userId,access:'allowed',conversation:null}),chat_id:chatId,name,username:from.username||null};
   if(c.access!=='blocked')c.access='allowed';
   s.saveCustomer(c);s.event('customer',{user_id:userId,chat_id:chatId,name,username:c.username,access:c.access});
   const reply=(t:string,k?:unknown)=>s.reply(chatId,t,k),command=text.split(/\s/)[0].split('@')[0];
   if(c.access==='blocked')return reply('Tài khoản này đang bị Studio chặn.');
   if(command==='/start'||callback==='menu')return reply(ui.welcome,ui.keyboard);
   if(command==='/help'||callback==='help')return reply(ui.help,ui.helpKeyboard(c));
   if(command==='/orders'||callback==='orders'){
    const orders=s.orders(userId).filter(o=>o.status!=='draft');
    return reply(orders.length?'📦 Đơn của bạn\n\n'+orders.map(o=>telegramCode(o)+' · '+telegramOrderLabel(o)+(o.job_status==='running'?' · '+o.progress+'%':'')).join('\n')+'\n\n'+(this.pcOnline()?'Bấm tên đơn để xem và phản hồi.':'Studio đang ngoại tuyến. Yêu cầu và phản hồi vẫn được lưu; tiến độ sẽ cập nhật khi Studio kết nối lại.'):'Bạn chưa gửi yêu cầu nào.',{inline_keyboard:[...orders.filter(o=>o.delivery_revision&&o.status==='approved').map(o=>[{text:'🎬 '+telegramCode(o)+' · Xem / Duyệt / Sửa',callback_data:'careview:'+o.id}]),...ui.orderKeyboard.inline_keyboard]});
   }
   if(this.care({c,text,callback,update,reply,hasAttachment:!!file}))return;
   if(command==='/new'||callback==='new'){
    const existing=c.conversation?s.order(c.conversation.orderId):null;
    if(existing?.status==='draft')return reply('📝 '+telegramCode(existing)+' đang nhập, chưa gửi tới Studio.',{inline_keyboard:[[{text:'▶️ Tiếp tục yêu cầu',callback_data:'resume:'+existing.id}],[{text:'🗑 Hủy yêu cầu',callback_data:'cancel:'+existing.id},ui.home]]});
    const o={id:crypto.randomUUID(),number:s.nextNumber(),customer_id:userId,status:'draft',brief:{channelName:'',channel:null,voice:defaultVoice,text:'',instructions:'',assets:[]},created:new Date().toISOString()};
    s.saveOrder(o);c.conversation={orderId:o.id,step:'platform'};s.saveCustomer(c);return reply(ui.platformPrompt,ui.platformKeyboard(o.id));
   }
   const [action,callbackId]=callback.split(':'),id=callbackId||c.conversation?.orderId;
   if(!id)return reply('Chọn Tạo yêu cầu video để bắt đầu.',ui.keyboard);
   const o=s.order(id);if(!o||o.customer_id!==userId)return reply('Không tìm thấy yêu cầu của bạn.',ui.keyboard);
   if(o.status!=='draft')return reply(telegramCode(o)+' đã được gửi. Chọn Đơn của tôi để theo dõi.',ui.keyboard);
   const step=(value:string)=>{c.conversation={orderId:id,step:value};s.saveCustomer(c);};
   const emit=()=>{s.event('order',o);o._eventId=Number(s.db.prepare('SELECT last_insert_rowid() id').get()!.id);s.saveOrder(o);};
   if(action==='cancel'||command==='/cancel'){o.status='cancelled';s.saveOrder(o);c.conversation=null;s.saveCustomer(c);emit();return reply('Đã hủy '+telegramCode(o)+'.',ui.keyboard);}
   if(action==='platforms'){step('platform');return reply(ui.platformPrompt,ui.platformKeyboard(id));}
   const choosing=c.conversation?.orderId===id&&c.conversation.step==='platform',choice=action==='platform'?callback.split(':')[2]:choosing?text.trim():undefined;
   const platform=ui.platforms.find(p=>p.toLowerCase()===choice?.toLowerCase());
   if(platform){o.brief.channel=platform;s.saveOrder(o);const next=o.brief.text.trim()?'assets':'brief';step(next);return reply('✅ Nền tảng đăng: '+platform+'\n\n'+(next==='assets'?ui.assetPrompt:ui.briefPrompt),next==='assets'?ui.attachments(id):{inline_keyboard:[[{text:'Đổi nền tảng',callback_data:'platforms:'+id},{text:'Hủy yêu cầu',callback_data:'cancel:'+id}]]});}
   if(!o.brief.channel||choosing||action==='platform'){
    step('platform');if(text.trim()&&!text.startsWith('/')){const combined=(o.brief.text+'\n'+text.trim()).trim();if(combined.length>60000)return reply('Nội dung tối đa 60.000 ký tự.',ui.platformKeyboard(id));o.brief.text=combined;s.saveOrder(o);}
    return reply(ui.platformPrompt,ui.platformKeyboard(id));
   }
   if(action==='resume')return reply(c.conversation?.step==='review'?ui.summary(o):c.conversation?.step==='assets'?ui.assetPrompt:ui.briefPrompt,c.conversation?.step==='review'?ui.actions(id):ui.attachments(id));
   if(action==='edit'){step('brief');return reply('✏️ Gửi lại toàn bộ nội dung thay thế trong một tin nhắn. Tư liệu đã thêm được giữ lại.\n\n'+ui.briefPrompt,{inline_keyboard:[[{text:'Hủy yêu cầu',callback_data:'cancel:'+id}]]});}
   if(action==='submit'){
    if(!o.brief.text.trim())return reply('Bạn chưa nhập nội dung. Hãy gửi nội dung bằng chữ trước.');
    o.status='pending';c.conversation=null;s.saveCustomer(c);emit();return reply('📥 Đã nhận '+telegramCode(o)+'!\n\nYêu cầu đang chờ Studio duyệt. Nội dung và tư liệu đã được lưu. Video chỉ được tạo sau khi Studio duyệt.',ui.keyboard);
   }
   if(action==='review'){if(!o.brief.text.trim())return reply(ui.briefPrompt,ui.attachments(id));step('review');return reply(ui.summary(o),ui.actions(id));}
   if(assetError)return reply(assetError,ui.attachments(id));
   if(asset){
    const combined=(o.brief.text+'\n'+String(update.message?.caption||'').trim()).trim();if(combined.length>60000)return reply('Nội dung và chú thích quá dài; tối đa 60.000 ký tự.',ui.attachments(id));
    o.brief.text=combined;o.brief.assets.push(asset);s.saveOrder(o);return reply('📎 Đã nhận '+o.brief.assets.length+'/10 tệp.\n'+asset.label+'\n\nGửi thêm ảnh/PDF hoặc bấm Tiếp tục.',ui.attachments(id));
   }
   if(text.trim()){
    if(text.startsWith('/'))return reply('Dùng các nút bên dưới hoặc /new, /orders, /help, /cancel.',ui.keyboard);
    const next=c.conversation?.step==='brief'?text.trim():(o.brief.text+'\n'+text.trim()).trim();if(next.length>60000)return reply('Nội dung tối đa 60.000 ký tự.');
    o.brief.text=next;s.saveOrder(o);step('assets');return reply(ui.assetPrompt,ui.attachments(id));
   }
   reply('Hãy gửi nội dung bằng chữ, ảnh JPG/PNG/WEBP hoặc PDF.',ui.attachments(id));
  });
  if(update.callback_query)await this.api.call('answerCallbackQuery',{callback_query_id:update.callback_query.id}).catch(()=>{});
 }
 pcOnline(){return Date.now()-Date.parse(this.store.get('pcSeen')||'')<45000;}
 care({c,text,callback,update,reply,hasAttachment}:any){
  const s=this.store,conv=c.conversation,caring=['revision','support'].includes(conv?.step),command=text.split(/\s/)[0];
  if(callback==='carecancel'||caring&&command==='/cancel'){c.conversation=null;s.saveCustomer(c);reply('Đã quay lại, chưa gửi yêu cầu sửa hoặc hỗ trợ.',ui.keyboard);return true;}
  let [action,id,rev]=callback.split(':');
  if(action==='resume'&&caring&&id===conv.orderId){action=conv.step==='revision'?'revise':'support';rev=String(conv.revision);}
  const explicit=['careview','approve','revise','download','support','received'].includes(action);
  if(callback&&!explicit||!explicit&&!caring||!explicit&&text.startsWith('/'))return false;
  const o=s.order(explicit?id:conv.orderId),revision=action==='careview'?o?.delivery_revision:explicit?Number(rev):conv.revision;
  if(!o||o.customer_id!==c.user_id||o.status!=='approved'||!o.draft_id){reply('Không tìm thấy video đã giao của bạn.',ui.keyboard);return true;}
  if(!revision||revision!==o.delivery_revision||!['sent','uncertain',...(action==='received'?['sending']:[])].includes(o.delivery_state)){reply('Nút này thuộc bản cũ hoặc video chưa giao xong. Mở Đơn của tôi để xem bản hiện tại.',ui.keyboard);return true;}
  if((action==='revise'||action==='support')&&conv&&conv.orderId!==o.id){reply('Bạn đang nhập cho đơn khác. Hoàn tất hoặc gửi /cancel trước.',ui.keyboard);return true;}
  if(action==='careview'){reply('🎬 '+telegramCode(o)+' · '+(o.customer_approved_revision===revision?'Bạn đã duyệt bản này.':'Chọn Duyệt video nếu hài lòng, hoặc Yêu cầu sửa để mô tả thay đổi.'),telegramReviewKeyboard(o.id,revision));return true;}
  if(action==='download'){
   if(o.archive?.revision!==revision||!s.db.prepare('SELECT hash FROM files WHERE hash=?').get(o.archive.hash)){reply('MP4 gốc chưa đồng bộ xong. Vui lòng thử lại khi Studio kết nối.',ui.keyboard);return true;}
   s.db.prepare('INSERT INTO outbox(chat,payload) VALUES (?,?)').run(c.chat_id,JSON.stringify({method:'sendDocument',hash:o.archive.hash,caption:'📥 '+telegramCode(o)+' · MP4 gốc '+o.archive.width+'×'+o.archive.height}));return true;
  }
  // Queue an intent while the PC is offline. Existing Studio care validation is
  // authoritative about finalized projects, active edits and stale revisions.
  if(action==='revise'||action==='support'){
   c.conversation={orderId:o.id,step:action==='revise'?'revision':'support',revision};s.saveCustomer(c);
   reply(action==='revise'?'✏️ Gửi MỘT tin nhắn mô tả đầy đủ:\n• Cảnh hoặc mốc giây cần sửa.\n• Nội dung hiện tại → nội dung mong muốn.\n• Những phần cần giữ nguyên.\n\nVí dụ: “Giây 5–10 đổi dòng cuối thành Nhắn tin để được tư vấn. Giữ nguyên hình ảnh, lời đọc và nhạc.”\n\nYêu cầu sẽ được lưu; hệ thống xử lý khi Studio kết nối. Có tư liệu thay thế thì chọn Cần hỗ trợ.':'💬 Gửi một tin nhắn mô tả điều bạn cần Studio hỗ trợ. Tin này không tự chạy sửa video.',{inline_keyboard:[[{text:'Quay lại, chưa gửi',callback_data:'carecancel'}]]});return true;
  }
  if(!explicit&&(!text.trim()||text.length>10000||hasAttachment)){reply('Gửi một tin nhắn chữ, tối đa 10.000 ký tự. Chưa chạy sửa từ tệp đính kèm.');return true;}
  const intent:RemoteCare={orderId:o.id,userId:c.user_id,revision,action:action==='approve'?'approve':action==='received'?'received':conv.step,text:explicit?'':text.trim(),updateId:update.update_id,messageId:update.callback_query?.message?.message_id};
  s.event('care',intent);c.conversation=null;s.saveCustomer(c);
  reply('📥 Đã lưu '+(intent.action==='approve'?'phản hồi duyệt':intent.action==='revision'?'yêu cầu sửa':intent.action==='received'?'xác nhận nhận video':'yêu cầu hỗ trợ')+' cho '+telegramCode(o)+'. Studio sẽ xác nhận khi kết nối và kiểm tra đúng bản video.',ui.keyboard);return true;
 }
 async flush(){
  const s=this.store,items=s.db.prepare("SELECT * FROM outbox WHERE status='pending' ORDER BY id LIMIT 8").all();
  for(const item of items){
   const next=Number(s.get('chatNext:'+item.chat)||0);if(next>Date.now())continue;
   s.db.prepare("UPDATE outbox SET status='sending' WHERE id=?").run(item.id);
   try{const p=JSON.parse(String(item.payload));if(p.method==='sendDocument')await this.api.sendDocument(String(item.chat),await this.verifiedFile(p.hash),p.caption);else await this.api.call('sendMessage',{...p,chat_id:item.chat});s.db.prepare("UPDATE outbox SET status='sent',error=NULL WHERE id=?").run(item.id);}
   catch(error){const e=error as TelegramApiError;s.db.prepare('UPDATE outbox SET status=?,error=? WHERE id=?').run(e.retryAfter?'pending':e.ambiguous?'uncertain':'failed',e.message,item.id);if(e.retryAfter)s.set('chatNext:'+item.chat,Date.now()+(e.retryAfter+1)*1000);}
   s.set('chatNext:'+item.chat,Math.max(Number(s.get('chatNext:'+item.chat)||0),Date.now()+1100));
  }
 }
}
