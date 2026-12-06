import path from 'node:path';
import {constants} from 'node:fs';
import {copyFile,link,mkdir,mkdtemp,rm,stat} from 'node:fs/promises';
import type {PoolConnection} from 'mysql2/promise';
import {db,rows,transaction,storage,Problem} from '../config/db';
import {telegramDraft,telegramOrder} from '../models/telegram';
import {savedExport} from './render';
import {fileIdentity} from './artifacts';
import {duration} from '../../../../shared/types';
import {telegramCode,telegramReviewKeyboard,type TelegramOrder} from '../../../../shared/telegram';
import {TelegramApi,TelegramApiError} from './telegramApi';
import {ffprobe,run} from '../config/media';
import {recordTelegramFeedback} from './telegramHistory';

export interface TelegramArtifact {order_id:string;revision:number;file:string;hash:string;width:number;height:number;seconds:number}
export async function telegramArtifact(id:string,revision:number,cx:PoolConnection|typeof db=db):Promise<TelegramArtifact>{
 const [saved]=await rows<TelegramArtifact>('SELECT * FROM telegram_deliveries WHERE order_id=? AND revision=?',[id,revision],cx);
 if(saved){
  const root=path.resolve(storage,'exports')+path.sep;
  if(!path.resolve(saved.file).toLowerCase().startsWith(root.toLowerCase())||await fileIdentity(saved.file)!==saved.hash)throw new Problem(409,'MP4 đã giao bị thiếu hoặc thay đổi. Studio cần kiểm tra.');
  return saved;
 }
 const {file,draft}=await telegramVideo(id,revision),hash=await fileIdentity(file);
 const metadata=JSON.parse((await run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',file],{windowsHide:true,timeout:20000})).stdout);
 const video=metadata.streams?.find((s:any)=>s.codec_type==='video');
 if(!video||![Number(video.width),Number(video.height),Number(metadata.format?.duration)].every(v=>Number.isFinite(v)&&v>0)||Math.min(Number(video.width),Number(video.height))<1080||video.codec_name!=='h264')throw new Problem(409,'Chỉ giao MP4 H.264 từ 1080p. Bản này chưa đạt độ phân giải yêu cầu; Studio cần xuất lại từ dự án gốc.');
 if((await stat(file)).size>50*1024*1024)throw new Problem(413,'MP4 lớn hơn 50 MB. Studio cần chọn cách giao file gốc; bot không tự giảm độ phân giải.');
 const destination=path.join(storage,'exports','telegram-'+id+'-'+revision+'.mp4');
 const staging=destination+'.'+crypto.randomUUID()+'.tmp';
 try{
  await copyFile(file,staging,constants.COPYFILE_EXCL);
  if(await fileIdentity(staging)!==hash)throw new Problem(409,'MP4 thay đổi khi lưu bản giao');
  try{await link(staging,destination);}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
 }finally{await rm(staging,{force:true});}
 if(await fileIdentity(destination)!==hash)throw new Problem(409,'File lưu giao khách không khớp MP4 đã xuất');
 const artifact={order_id:id,revision,file:destination,hash,width:Number(video.width),height:Number(video.height),seconds:Number(metadata.format.duration)};
 await cx.query('INSERT IGNORE INTO telegram_deliveries(order_id,revision,file,hash,width,height,seconds,caption) VALUES (?,?,?,?,?,?,?,?)',[id,revision,destination,hash,artifact.width,artifact.height,artifact.seconds,draft.output!.caption]);
 return artifact;
}

export async function telegramVideo(id:string,revision?:number){
 const {order,draft}=await telegramDraft(id);
 if(order.status!=='approved'||draft.status!=='done'||!draft.output||!draft.export_path)throw new Problem(409,'Video chưa sẵn sàng. Mở bản nháp để hoàn tất trước.');
 if(revision!==undefined&&draft.output.id!==revision)throw new Problem(409,'Bản dựng đã thay đổi. Mở lại đơn trước khi gửi.');
 const file=await savedExport(draft.export_path,draft.output.finalized?.frames??duration(draft.output.timeline),draft.output.finalized);
 if(!file)throw new Problem(409,'Không tìm thấy MP4 đã xuất');
 return {order,draft,file};
}
export async function sendTelegramVideo(id:string,revision:number,client:TelegramApi,resendUncertain=false){
 const before=await telegramOrder(id);
 if(before.delivery_state==='sent'&&before.delivery_revision===revision)return before;
 if(before.delivery_state==='sending')throw new Problem(409,'Đơn đang gửi MP4. Không gửi lại trong lúc này.');
 if(before.delivery_state==='uncertain'&&!resendUncertain)throw new Problem(409,'Chưa xác định khách đã nhận video hay chưa. Kiểm tra cuộc trò chuyện và xác nhận trước khi gửi lại.');
 if(before.customer_access!=='allowed')throw new Problem(403,'Khách chưa được cấp quyền');
 const {file,draft}=await telegramVideo(id,revision);
 const artifact=await telegramArtifact(id,revision);
 if((await stat(file)).size>50*1024*1024)throw new Problem(413,'MP4 lớn hơn giới hạn gửi trực tiếp 50 MB. Tải bản gốc và chọn cách giao file phù hợp; hệ thống không tự giảm chất lượng.');
 const root=path.join(storage,'runtime');await mkdir(root,{recursive:true});
 const dir=await mkdtemp(path.join(root,'telegram-delivery-')),snapshot=path.join(dir,'video.mp4');
 let claimed=false;
 try{
  const hash=artifact.hash;await copyFile(artifact.file,snapshot);
  if(await fileIdentity(snapshot)!==hash)throw new Problem(409,'MP4 thay đổi trong lúc chuẩn bị gửi');
  const recipient=await transaction(async cx=>{
   const [order]=await rows<TelegramOrder>('SELECT * FROM telegram_orders WHERE id=? FOR UPDATE',[id],cx);
   if(!order||order.status!=='approved'||order.draft_id!==draft.id)throw new Problem(409,'Đơn đã thay đổi');
   if(order.delivery_state==='sent'&&order.delivery_revision===revision)return null;
   if(order.delivery_state==='sending'||order.delivery_state==='uncertain'&&!resendUncertain)throw new Problem(409,'Đơn đang gửi hoặc cần xác nhận kết quả trước khi gửi lại');
   const [head]=await rows<{output:{id:number}|null;export_path:string|null;status:string}>('SELECT d.output,d.export_path,j.status FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[draft.id],cx);
   if(head?.output?.id!==revision||head.export_path!==file||head.status!=='done')throw new Problem(409,'Bản dựng đã thay đổi. Kiểm tra lại trước khi gửi.');
   const [customer]=await rows<{chat_id:string;access:string}>('SELECT chat_id,access FROM telegram_customers WHERE user_id=?',[order.customer_id],cx);
   if(customer.access!=='allowed')throw new Problem(403,'Khách chưa được cấp quyền');
   await cx.query("UPDATE telegram_orders SET delivery_state='sending',delivery_revision=?,delivery_message_id=NULL,delivery_error=NULL,delivered_at=NULL WHERE id=?",[revision,id]);
   return {chatId:customer.chat_id,number:order.number};
  });
  if(!recipient)return telegramOrder(id);
  claimed=true;
  const receipt=await client.sendVideo(recipient.chatId,snapshot,'🎬 '+telegramCode(recipient)+' — Video 1080p của bạn từ MT Studio\n\nXem video rồi chọn Duyệt hoặc Yêu cầu sửa. Để lấy file gốc, bấm “Tải MP4 gốc 1080p”.',telegramReviewKeyboard(id,revision),artifact);
  await transaction(async cx=>{
   await cx.query("UPDATE telegram_orders SET delivery_state='sent',delivery_message_id=?,delivery_error=NULL,delivered_at=CURRENT_TIMESTAMP WHERE id=? AND delivery_revision=?",[receipt.message_id,id,revision]);
   await cx.query('UPDATE telegram_deliveries SET delivered_at=COALESCE(delivered_at,CURRENT_TIMESTAMP),message_id=? WHERE order_id=? AND revision=?',[receipt.message_id,id,revision]);
   await recordTelegramFeedback(cx,id,revision,'delivered',null,'delivery:'+id+':'+receipt.message_id);
   await cx.query("UPDATE telegram_edits SET status='done',error=NULL WHERE order_id=? AND result_revision=? AND status IN ('ready','delivering','failed')",[id,revision]);
  });
  return telegramOrder(id);
 }catch(error){
  if(claimed){
   const ambiguous=!(error instanceof TelegramApiError)||error.ambiguous;
   const message=error instanceof TelegramApiError?error.message:'Chưa xác định kết quả gửi. Kiểm tra cuộc trò chuyện của khách trước khi gửi lại.';
   await db.query("UPDATE telegram_orders SET delivery_state=?,delivery_error=? WHERE id=? AND delivery_revision=? AND delivery_state='sending'",[ambiguous?'uncertain':'failed',message,id,revision]).catch(()=>{});
   throw new Problem(503,message);
  }
  throw error;
 }finally{
  if(path.dirname(dir)!==path.resolve(root))throw Error('Invalid Telegram delivery directory');
  await rm(dir,{recursive:true,force:true});
 }
}
export async function confirmTelegramDelivery(id:string,revision:number){
 const [result]=await db.query<import('mysql2').ResultSetHeader>("UPDATE telegram_orders SET delivery_state='sent',delivery_error=NULL,delivered_at=CURRENT_TIMESTAMP WHERE id=? AND delivery_state='uncertain' AND delivery_revision=?",[id,revision]);
 if(!result.affectedRows)throw new Problem(409,'Trạng thái gửi đã thay đổi');
 await db.query('UPDATE telegram_deliveries SET delivered_at=COALESCE(delivered_at,CURRENT_TIMESTAMP) WHERE order_id=? AND revision=?',[id,revision]);
 await recordTelegramFeedback(db,id,revision,'delivery_confirmed',null,'confirmed:'+id+':'+revision);
 return telegramOrder(id);
}
export async function preserveKnownDelivery(id:string){
 const order=await telegramOrder(id);
 if(order.delivery_state!=='sent'||!order.delivery_revision||!order.draft_id)return;
 const {draft}=await telegramDraft(id);
 if(draft.output?.id!==order.delivery_revision||draft.status!=='done')return;
 await telegramArtifact(id,order.delivery_revision);
 await db.query('UPDATE telegram_deliveries SET caption=COALESCE(caption,?),delivered_at=COALESCE(delivered_at,?),message_id=COALESCE(message_id,?) WHERE order_id=? AND revision=?',[draft.output.caption,order.delivered_at,order.delivery_message_id,id,order.delivery_revision]);
}
