import type {PoolConnection} from 'mysql2/promise';
import {db,rows,transaction,Problem} from '../config/db';
import {createDraft,detail,skills,getSkill} from './studio';
import {defaultVoice,voices} from '../../../../shared/voices';
import {ownedCustomerAssets} from '../services/customerAssets';
import {searchTelegramOrders} from '../services/telegramSearch';
import {telegramCode,type TelegramBrief,type TelegramCustomer,type TelegramOrder} from '../../../../shared/telegram';

export const emptyTelegramBrief=():TelegramBrief=>({channelName:'',channel:null,voice:defaultVoice,text:'',instructions:'',assets:[]});
const selectOrder=`SELECT o.*,c.name customer_name,c.username,c.access customer_access,j.status job_status,j.progress,j.stage,j.error job_error,
 CAST(JSON_UNQUOTE(JSON_EXTRACT(d.output,'$.id')) AS UNSIGNED) revision,JSON_UNQUOTE(JSON_EXTRACT(j.plan,'$.title')) title,
 (SELECT JSON_OBJECT('id',e.id,'instruction',e.instruction,'status',e.status,'error',e.error,'result_revision',e.result_revision) FROM telegram_edits e WHERE e.order_id=o.id ORDER BY e.created DESC,e.base_revision DESC,e.id DESC LIMIT 1) last_edit
 FROM telegram_orders o JOIN telegram_customers c ON c.user_id=o.customer_id
 LEFT JOIN drafts d ON d.id=o.draft_id LEFT JOIN jobs j ON j.draft_id=o.draft_id`;

export async function telegramOrder(id:string,cx:PoolConnection|typeof db=db){
 const [order]=await rows<TelegramOrder>(selectOrder+' WHERE o.id=?',[id],cx);
 if(!order)throw new Problem(404,'Không tìm thấy đơn Telegram');return order;
}
export async function telegramCustomerOrders(userId:string,cx:PoolConnection|typeof db=db){return rows<TelegramOrder>(selectOrder+" WHERE o.customer_id=? AND o.status<>'draft' ORDER BY o.number DESC LIMIT 10",[userId],cx);}
export async function telegramDashboard(query:unknown={}){
 const [result,customers,profiles]=await Promise.all([
  searchTelegramOrders(selectOrder,query),
  rows<TelegramCustomer>('SELECT user_id,chat_id,name,username,access,skill_id,created,updated FROM telegram_customers ORDER BY created DESC LIMIT 200'),skills(),
 ]);
 return {...result,customers,skills:profiles};
}
export async function queueTelegram(cx:PoolConnection|typeof db,chatId:string,payload:Record<string,unknown>){
 await cx.query('INSERT INTO telegram_outbox(chat_id,payload) VALUES (?,?)',[chatId,JSON.stringify(payload)]);
}
export async function telegramCustomerAccess(id:string,access:'allowed'|'blocked'){
 await transaction(async cx=>{
  const [customer]=await rows<TelegramCustomer>('SELECT * FROM telegram_customers WHERE user_id=? FOR UPDATE',[id],cx);
  if(!customer)throw new Problem(404,'Khách chưa mở bot. Hãy nhờ khách gửi /start trước.');
  if(customer.access===access)return;
  await cx.query('UPDATE telegram_customers SET access=? WHERE user_id=?',[access,id]);
  if(access==='allowed')await queueTelegram(cx,customer.chat_id,{text:'✅ Studio đã bỏ chặn tài khoản của bạn. Gửi /start để tạo yêu cầu video.'});
 });
}
export async function telegramCustomerProfile(id:string,skillId:string|null){
 if(skillId)await getSkill(skillId);
 const [result]=await db.query<import('mysql2').ResultSetHeader>('UPDATE telegram_customers SET skill_id=? WHERE user_id=?',[skillId,id]);
 if(!result.affectedRows)throw new Problem(404,'Không tìm thấy khách');
}
export async function approveTelegramOrder(id:string,options:{channelName?:string;channel?:TelegramBrief['channel'];voice?:string;instructions?:string;skillId?:string|null;assetIds?:string[]}){
 return transaction(async cx=>{
  const [stored]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? FOR UPDATE',[id],cx);
  if(!stored)throw new Problem(404,'Không tìm thấy đơn');
  if(stored.status==='approved'&&stored.draft_id)return {draftId:stored.draft_id};
  if(stored.status!=='pending')throw new Problem(409,'Đơn không còn chờ duyệt');
  const [customer]=await rows<TelegramCustomer>('SELECT * FROM telegram_customers WHERE user_id=?',[stored.customer_id],cx);
  if(customer.access==='blocked')throw new Problem(403,'Khách này đang bị chặn.');
  const skillId=(options.skillId===undefined?customer.skill_id:options.skillId)||undefined;
  const skill=skillId?await getSkill(skillId,cx):null;
  const reused=await ownedCustomerAssets(stored.customer_id,options.assetIds||[],cx);
  const brief={...stored.brief,...Object.fromEntries(Object.entries(options).filter(([k,v])=>!['skillId','assetIds'].includes(k)&&v!==undefined))};
  brief.assets=[...brief.assets,...reused.filter(a=>!brief.assets.some(b=>b.media===a.media)).map(({label,media,kind,bytes})=>({label,media,kind,bytes}))];
  if(brief.assets.length>10)throw new Problem(400,'Tổng tư liệu của đơn tối đa 10 tệp');
  if(!options.voice&&skill?.settings.voice)brief.voice=skill.settings.voice;
  if(!brief.channelName.trim())throw new Problem(400,'Nhập tên kênh hoặc thương hiệu trước khi duyệt');
  if(!brief.channel||!['TikTok','Facebook','Threads'].includes(brief.channel))throw new Problem(400,'Chọn nền tảng đăng video trước khi duyệt');
  if(!brief.text.trim()&&!brief.assets.length)throw new Problem(400,'Đơn chưa có nội dung hoặc tư liệu');
  if(!voices.some(v=>v.id===brief.voice))throw new Problem(400,'Giọng đọc không hợp lệ');
  const draftId=crypto.randomUUID();
  await createDraft(draftId,'video',brief.channel,'auto',[
   ...(brief.text.trim()?[{kind:'text' as const,label:'Yêu cầu '+telegramCode(stored),extracted:brief.text.trim()}]:[]),
   ...brief.assets.map(({kind,label,media})=>({kind,label,media})),
  ],brief.text.trim().slice(0,200)||null,brief.voice,skillId,
  {name:brief.channelName.trim(),topic:'',preset:'custom',...(brief.instructions.trim()?{instructions:brief.instructions.trim()}:{})},cx);
  await cx.query("UPDATE telegram_orders SET status='approved',brief=?,draft_id=? WHERE id=?",[JSON.stringify(brief),draftId,id]);
  await queueTelegram(cx,customer.chat_id,{text:'✅ '+telegramCode(stored)+' đã được duyệt và vào hàng chờ sản xuất. Bạn có thể xem tiến độ trong “Đơn của tôi”.'});
  return {draftId};
 });
}
export async function rejectTelegramOrder(id:string,note:string){
 await transaction(async cx=>{
  const order=await telegramOrder(id,cx);
  const [locked]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? FOR UPDATE',[id],cx);
  if(locked.status==='rejected')return;
  if(locked.status!=='pending')throw new Problem(409,'Chỉ từ chối đơn đang chờ duyệt');
  await cx.query("UPDATE telegram_orders SET status='rejected',note=? WHERE id=?",[note,id]);
  const [customer]=await rows<TelegramCustomer>('SELECT * FROM telegram_customers WHERE user_id=?',[locked.customer_id],cx);
  await queueTelegram(cx,customer.chat_id,{text:'MT Studio chưa nhận '+telegramCode(order)+'.'+(note?'\nLý do: '+note:'')+'\nBạn có thể tạo yêu cầu mới từ menu.'});
 });
}
export async function telegramDraft(id:string){const order=await telegramOrder(id);if(!order.draft_id)throw new Problem(409,'Đơn chưa có bản dựng');return {order,draft:await detail(order.draft_id)};}
