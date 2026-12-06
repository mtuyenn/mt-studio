import type {PoolConnection} from 'mysql2/promise';
import {db,rows,transaction,Problem} from '../config/db';
import {detail,approve} from '../models/studio';
import {queueTelegram} from '../models/telegram';
import {queueTimelineEdit} from './editQueue';
import {recordTelegramFeedback} from './telegramHistory';
import {createHash} from 'node:crypto';
import {sendTelegramVideo,telegramArtifact} from './telegramDelivery';
import type {TelegramApi} from './telegramApi';
import {telegramCode,telegramReviewKeyboard,type TelegramOrder} from '../../../../shared/telegram';

export type CareConversation={orderId:string;step:'revision'|'support';revision:number};
type Conversation={orderId:string;step:string;revision?:number}|null;
const mainMenu={inline_keyboard:[[{text:'📦 Đơn của tôi',callback_data:'orders'},{text:'🏠 Menu chính',callback_data:'menu'}]]};
const cancelKeyboard={inline_keyboard:[[{text:'Quay lại, chưa sửa',callback_data:'carecancel'}]]};
const revisionGuide='✏️ Bạn muốn sửa video như thế nào?\n\nGửi MỘT tin nhắn đầy đủ, gồm:\n• Cảnh hoặc mốc giây cần sửa.\n• Nội dung hiện tại → nội dung mong muốn.\n• Những phần cần giữ nguyên.\n\nVí dụ: “Ở giây 5–10, đổi dòng cuối thành Nhắn tin để nhận tư vấn. Giữ nguyên hình ảnh, lời đọc và nhạc.”\n\nSau khi gửi tin nhắn, hệ thống bắt đầu sửa tự động. Bản mới sẽ được kiểm tra và gửi lại tại đây. Không cần tạo đơn mới. Nếu cần gửi tư liệu thay thế hoặc trao đổi thêm, chọn Cần hỗ trợ.';

export async function handleTelegramCare(input:{cx:PoolConnection;userId:string;chatId:string;text:string;callback:string;updateId:number;conversation:Conversation;hasAttachment:boolean}){
 const {cx,userId,chatId,text,callback,updateId,conversation}=input;
 const reply=(text:string,markup:Record<string,unknown>=mainMenu)=>queueTelegram(cx,chatId,{text,reply_markup:markup});
 const caring=conversation?.step==='revision'||conversation?.step==='support';
 if(callback==='carecancel'||caring&&text.split(/\s/)[0]==='/cancel'){
  if(caring)await cx.query('UPDATE telegram_customers SET conversation=NULL WHERE user_id=?',[userId]);await reply('Đã quay lại. Chưa gửi yêu cầu sửa hoặc hỗ trợ.');return true;
 }
 let [action,id,rawRevision]=callback.split(':');
 if(action==='resume'&&caring&&id===conversation!.orderId){action=conversation!.step==='revision'?'revise':'support';rawRevision=String(conversation!.revision);}
 const careAction=['approve','revise','download','support','careview'].includes(action);
 if(callback&&!careAction)return false;
 if(!careAction&&!caring)return false;
 if(!careAction&&text.startsWith('/'))return false;
 const orderId=careAction?id:conversation!.orderId;
 if(!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(orderId||'')){await reply('Không tìm thấy đơn video này.');return true;}
 const [order]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? AND customer_id=? FOR UPDATE',[orderId,userId],cx);
 if(!order||order.status!=='approved'||!order.draft_id){await reply('Không tìm thấy video đã giao của bạn.');return true;}
 if(['support','revise'].includes(action)&&conversation&&conversation.orderId!==order.id){await reply('Bạn đang nhập yêu cầu cho một đơn khác. Hoàn tất hoặc gửi /cancel trước khi chuyển đơn.');return true;}
 const d=await detail(order.draft_id),revision=action==='careview'?order.delivery_revision:careAction?Number(rawRevision):conversation!.revision;
 if(!Number.isSafeInteger(revision)||!revision||revision!==order.delivery_revision||!['sent','uncertain'].includes(order.delivery_state)){
  await reply('Nút này thuộc bản cũ hoặc video chưa giao xong. Mở “Đơn của tôi” để xem bản hiện tại.');return true;
 }
 if(action==='download'){
  try{
   const file=await telegramArtifact(order.id,revision,cx);
   await queueTelegram(cx,chatId,{method:'sendDocument',file:file.file,hash:file.hash,caption:'📥 '+telegramCode(order)+' · MP4 gốc '+file.width+'×'+file.height+'\nDùng tệp gốc này để đăng hoặc lưu trữ.'});
   await reply('Đang gửi MP4 gốc 1080p dưới dạng Tệp để bạn tải xuống.');
  }catch(e){if(!(e instanceof Problem))throw e;await reply(e.message);}
  return true;
 }
 if(action==='support'||caring&&conversation!.step==='support'){
  if(action==='support'){
   await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:order.id,step:'support',revision}),userId]);
   await reply('💬 Bạn cần Studio hỗ trợ điều gì với '+telegramCode(order)+'?\nGửi một tin nhắn mô tả. Studio sẽ nhận được yêu cầu trong màn quản lý đơn; tin này không tự chạy sửa video.',cancelKeyboard);return true;
  }
  if(!text.trim()||text.length>10000){await reply('Hãy mô tả bằng một tin nhắn chữ, tối đa 10.000 ký tự. Nếu có tư liệu mới, ghi rõ để Studio trao đổi thêm.',cancelKeyboard);return true;}
  await cx.query('UPDATE telegram_orders SET support_request=? WHERE id=?',[JSON.stringify({message:text.trim(),created:new Date().toISOString()}),order.id]);
  await recordTelegramFeedback(cx,order.id,revision,'support_requested',text.trim(),'support:'+updateId);
  await cx.query('UPDATE telegram_customers SET conversation=NULL WHERE user_id=?',[userId]);
  await reply('✅ Đã chuyển yêu cầu hỗ trợ của '+telegramCode(order)+' tới Studio. Bạn vẫn có thể xem tiến độ trong “Đơn của tôi”.');return true;
 }
 if(d.output?.id===revision&&!['queued','running'].includes(d.status)&&order.delivery_state==='uncertain'&&['approve','revise'].includes(action)){
  await cx.query("UPDATE telegram_orders SET delivery_state='sent',delivery_error=NULL,delivered_at=COALESCE(delivered_at,CURRENT_TIMESTAMP) WHERE id=?",[order.id]);order.delivery_state='sent';
 }
 if(d.output?.id!==revision||['queued','running'].includes(d.status)||order.delivery_state!=='sent'){
  await reply('⏳ '+telegramCode(order)+' đang có bản mới hoặc đang xử lý. Chờ video mới rồi duyệt/yêu cầu sửa trên tin nhắn mới nhất.');return true;
 }
 if(action==='careview'){
  await reply('🎬 '+telegramCode(order)+' · '+(order.customer_approved_revision===revision?'Bạn đã duyệt bản này.':'Video đang chờ bạn xem và phản hồi.')+'\n\nChọn Duyệt video nếu đã hài lòng; chọn Yêu cầu sửa để hệ thống chỉnh lại. Nút Tải MP4 gốc lấy tệp 1080p.',telegramReviewKeyboard(order.id,revision));return true;
 }
 if(action==='approve'){
  try{const artifact=await telegramArtifact(order.id,revision,cx);await approve(order.draft_id,revision,{cx,expectedHash:artifact.hash});}
  catch(error){if(!(error instanceof Problem))throw error;await reply(error.message,telegramReviewKeyboard(order.id,revision));return true;}
  await cx.query('UPDATE telegram_orders SET customer_approved_revision=?,customer_approved_at=CURRENT_TIMESTAMP WHERE id=?',[revision,order.id]);
  await recordTelegramFeedback(cx,order.id,revision,'approved',null,'approved:'+order.id+':'+revision);
  await cx.query('UPDATE telegram_deliveries SET delivered_at=COALESCE(delivered_at,CURRENT_TIMESTAMP) WHERE order_id=? AND revision=?',[order.id,revision]);
  if(conversation?.orderId===order.id&&caring)await cx.query('UPDATE telegram_customers SET conversation=NULL WHERE user_id=?',[userId]);
  await reply('✅ Đã duyệt phiên bản video '+telegramCode(order)+' để đăng social; Studio đã cập nhật cùng trạng thái duyệt.\nBạn có thể tải MP4 gốc bên dưới. Dự án vẫn được giữ để sửa tiếp; bản sửa mới cần được duyệt lại.',telegramReviewKeyboard(order.id,revision));return true;
 }
 if(d.published){await reply('Video này đã đăng. Dữ liệu dự án được giữ; chọn Cần hỗ trợ để Studio tạo bản sửa riêng cho bài đăng.',telegramReviewKeyboard(order.id,revision));return true;}
 if(d.output.finalized||!d.output.timeline.tracks.visual.length){
  await reply('Bản cũ này không còn dữ liệu biên tập do cơ chế lưu trữ trước đây. Chọn Cần hỗ trợ để Studio kiểm tra khả năng khôi phục nguồn.',telegramReviewKeyboard(order.id,revision));return true;
 }
 if(action==='revise'){
  if(conversation&&conversation.orderId!==order.id){await reply('Bạn đang nhập yêu cầu cho một đơn khác. Hoàn tất hoặc gửi /cancel trước khi sửa đơn này.');return true;}
  await cx.query('UPDATE telegram_customers SET conversation=? WHERE user_id=?',[JSON.stringify({orderId:order.id,step:'revision',revision}),userId]);
  await reply(revisionGuide,cancelKeyboard);return true;
 }
 if(!text.trim()||text.length>10000||input.hasAttachment){await reply('Hãy gửi mô tả sửa bằng một tin nhắn chữ, tối đa 10.000 ký tự. Chưa chạy sửa từ tệp đính kèm.\n\n'+revisionGuide,cancelKeyboard);return true;}
 try{
  // Preserve videos sent before delivery snapshots were introduced, too.
  await telegramArtifact(order.id,revision,cx);
  const run=await queueTimelineEdit(d,{instruction:text.trim(),expectedRevision:revision,caption:d.output.caption},d.output.timeline,cx);
  const editId=crypto.randomUUID();
  await cx.query('INSERT INTO telegram_edits(id,order_id,update_id,base_revision,instruction,run_id) VALUES (?,?,?,?,?,?)',[editId,order.id,updateId,revision,text.trim(),run]);
  await recordTelegramFeedback(cx,order.id,revision,'revision_requested',text.trim(),'edit:'+editId);
  await cx.query('UPDATE telegram_orders SET customer_approved_revision=NULL,customer_approved_at=NULL,notified_status=NULL WHERE id=?',[order.id]);
  await cx.query('UPDATE telegram_customers SET conversation=NULL WHERE user_id=?',[userId]);
  await reply('🛠 Đã nhận yêu cầu sửa '+telegramCode(order)+'.\n\n'+text.trim().slice(0,2200)+'\n\nHệ thống đang xếp hàng chỉnh sửa. Khi hoàn tất kiểm tra, bot tự gửi bản mới để bạn duyệt. Các phần không được yêu cầu sẽ được giữ nguyên.');
 }catch(e){if(!(e instanceof Problem))throw e;await reply(e.message+'\nChọn Cần hỗ trợ nếu cần Studio kiểm tra.',telegramReviewKeyboard(order.id,revision));}
 return true;
}

let maintaining=false;
export async function replyTelegramSupport(id:string,message:string,expectedCreated:string){
 await transaction(async cx=>{
  const [order]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? FOR UPDATE',[id],cx);
  if(!order?.support_request||order.support_request.created!==expectedCreated)throw new Problem(409,'Yêu cầu hỗ trợ đã thay đổi. Mở lại đơn trước khi trả lời.');
  const [customer]=await rows<{chat_id:string;access:string}>('SELECT chat_id,access FROM telegram_customers WHERE user_id=?',[order.customer_id],cx);
  if(customer.access!=='allowed')throw new Problem(403,'Khách chưa được cấp quyền');
  if(order.support_request.answer===message)return;
  await queueTelegram(cx,customer.chat_id,{text:'💬 Studio trả lời '+telegramCode(order)+'\n\n'+message,reply_markup:mainMenu});
  await recordTelegramFeedback(cx,id,order.delivery_revision,'support_replied',message,'reply:'+id+':'+expectedCreated+':'+createHash('sha256').update(message).digest('hex').slice(0,24));
  await cx.query('UPDATE telegram_orders SET support_request=? WHERE id=?',[JSON.stringify({...order.support_request,answer:message,repliedAt:new Date().toISOString()}),id]);
 });
}
export async function maintainTelegramCare(client:TelegramApi){
 if(maintaining)return;maintaining=true;
 try{
  const edits=await rows<any>(`SELECT e.*,o.number,o.delivery_revision,o.delivery_state,o.customer_id,c.chat_id,c.access,j.status job_status,j.error job_error,j.state->>'$.run' current_run,CAST(d.output->>'$.id' AS UNSIGNED) revision
   FROM telegram_edits e JOIN telegram_orders o ON o.id=e.order_id JOIN telegram_customers c ON c.user_id=o.customer_id
   LEFT JOIN drafts d ON d.id=o.draft_id LEFT JOIN jobs j ON j.draft_id=d.id WHERE e.status IN ('queued','ready') ORDER BY e.created LIMIT 12`);
  for(const edit of edits){
   if(edit.status==='queued'){
    if(edit.current_run===edit.run_id&&['queued','running'].includes(edit.job_status))continue;
    const good=edit.current_run===edit.run_id&&edit.job_status==='done'&&edit.revision!==edit.base_revision;
    await transaction(async cx=>{
     const [result]=await cx.query<import('mysql2').ResultSetHeader>('UPDATE telegram_edits SET status=?,result_revision=?,error=? WHERE id=? AND status=\'queued\'',[good?'ready':'failed',good?edit.revision:null,good?null:edit.job_error||'Dự án đã thay đổi hoặc cần Studio kiểm tra.',edit.id]);
     if(!result.affectedRows||good)return;
     await queueTelegram(cx,edit.chat_id,{text:'🛠 Yêu cầu sửa '+telegramCode(edit)+' đang cần Studio kiểm tra. Bản đã giao được giữ nguyên; bot chưa gửi một bản sửa chưa đạt kiểm tra.',reply_markup:mainMenu});
    });
    if(!good)continue;edit.result_revision=edit.revision;
   }
   if(edit.access!=='allowed')continue;
   const [claimed]=await db.query<import('mysql2').ResultSetHeader>("UPDATE telegram_edits SET status='delivering' WHERE id=? AND status='ready'",[edit.id]);
   if(!claimed.affectedRows)continue;
   try{await sendTelegramVideo(edit.order_id,edit.result_revision,client);}
   catch(e){
    const message=e instanceof Error?e.message:'Chưa giao được bản sửa';
    await transaction(async cx=>{await cx.query("UPDATE telegram_edits SET status='failed',error=? WHERE id=? AND status='delivering'",[message,edit.id]);await queueTelegram(cx,edit.chat_id,{text:'Video sửa của '+telegramCode(edit)+' chưa giao được. Studio cần kiểm tra trước khi gửi lại để tránh gửi trùng.',reply_markup:mainMenu});});
   }
  }
 }finally{maintaining=false;}
}
