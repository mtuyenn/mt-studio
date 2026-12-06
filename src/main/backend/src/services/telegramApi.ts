import {openAsBlob} from 'node:fs';
import {stat} from 'node:fs/promises';

export class TelegramApiError extends Error {
 constructor(message:string,public ambiguous=false,public retryAfter?:number){super(message);}
}
export class TelegramApi {
 constructor(private token:string,private origin='https://api.telegram.org'){}
 async call<T=any>(method:string,body:Record<string,unknown>|FormData={},timeout=15000,signal?:AbortSignal):Promise<T>{
  let response:Response;
  try{
   response=await fetch(this.origin+'/bot'+this.token+'/'+method,{
    method:'POST',...(body instanceof FormData?{body}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
    signal:signal?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout),
   });
  }catch{throw new TelegramApiError('Không xác định được kết quả kết nối Telegram. Kiểm tra cuộc trò chuyện trước khi gửi lại.',true);}
  let value:any;
  try{value=await response.json();}catch{throw new TelegramApiError('Telegram trả phản hồi chưa xác định.',true);}
  if(!value.ok){
   const description=String(value.description||'Telegram HTTP '+response.status).replaceAll(this.token,'[đã ẩn]');
   throw new TelegramApiError(description,response.status>=500,value.parameters?.retry_after);
  }
  return value.result as T;
 }
 async download(fileId:string,maxBytes:number,signal?:AbortSignal){
  const meta=await this.call<{file_path:string;file_size?:number}>('getFile',{file_id:fileId},15000,signal);
  if(meta.file_size&&meta.file_size>maxBytes)throw new TelegramApiError('Tệp quá lớn. Tối đa 12 MB mỗi tệp.');
  if(!meta.file_path||!/^[\w./-]+$/.test(meta.file_path)||meta.file_path.includes('..'))throw new TelegramApiError('Đường dẫn tệp Telegram không hợp lệ.');
  let response:Response;
  try{response=await fetch(this.origin+'/file/bot'+this.token+'/'+meta.file_path,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(60000)});}catch{throw new TelegramApiError('Chưa tải được tư liệu từ Telegram. Hãy gửi lại tệp.');}
  if(!response.ok||!response.body)throw new TelegramApiError('Chưa tải được tư liệu từ Telegram. Hãy gửi lại tệp.');
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>maxBytes){await reader.cancel();throw new TelegramApiError('Tệp quá lớn. Tối đa 12 MB mỗi tệp.');}chunks.push(value);}}
  catch(error){if(error instanceof TelegramApiError)throw error;throw new TelegramApiError('Tải tư liệu bị gián đoạn. Hãy gửi lại tệp.');}
  return Buffer.concat(chunks);
 }
 async sendVideo(chatId:string,file:string,caption:string,markup:Record<string,unknown>,video?:{width:number;height:number;seconds:number}){
  if((await stat(file)).size>50*1024*1024)throw new TelegramApiError('MP4 vượt giới hạn gửi trực tiếp 50 MB của Telegram Bot API.');
  const body=new FormData();body.set('chat_id',chatId);body.set('caption',caption);body.set('supports_streaming','true');
  body.set('reply_markup',JSON.stringify(markup));
  if(video){body.set('width',String(video.width));body.set('height',String(video.height));body.set('duration',String(Math.ceil(video.seconds)));}
  body.set('video',await openAsBlob(file,{type:'video/mp4'}),'MT-Studio.mp4');
  return this.call<{message_id:number}>('sendVideo',body,180000);
 }
 async sendDocument(chatId:string,file:string,caption:string){
  if((await stat(file)).size>50*1024*1024)throw new TelegramApiError('MP4 vượt giới hạn gửi tệp 50 MB của Telegram.');
  const body=new FormData();body.set('chat_id',chatId);body.set('caption',caption);body.set('disable_content_type_detection','true');
  body.set('document',await openAsBlob(file,{type:'application/octet-stream'}),'MT-Studio-1080p.mp4');
  return this.call<{message_id:number}>('sendDocument',body,180000);
 }
}
