import type {PoolConnection} from 'mysql2/promise';
import {db,rows} from '../config/db';
import {telegramOrder} from '../models/telegram';
import type {TelegramHistory} from '../../../../shared/telegram';

export async function recordTelegramFeedback(cx:PoolConnection|typeof db,id:string,revision:number|null,kind:string,body:string|null,eventKey:string){
 await cx.query('INSERT IGNORE INTO telegram_feedback(order_id,revision,kind,body,event_key) VALUES (?,?,?,?,?)',[id,revision,kind,body,eventKey]);
}
export async function telegramHistory(id:string):Promise<TelegramHistory>{
 const order=await telegramOrder(id);
 const [videos,feedback,edits]=await Promise.all([
  rows<any>('SELECT revision,width,height,seconds,caption,delivered_at,message_id,created FROM telegram_deliveries WHERE order_id=? ORDER BY revision DESC',[id]),
  rows<any>('SELECT id,revision,kind,body,created FROM telegram_feedback WHERE order_id=? ORDER BY created DESC,id DESC',[id]),
  rows<any>('SELECT id,base_revision,result_revision,instruction,status,error,created FROM telegram_edits WHERE order_id=? ORDER BY created DESC,base_revision DESC',[id]),
 ]);
 return {videos:videos.map(v=>({...v,approved:feedback.some(f=>f.kind==='approved'&&f.revision===v.revision)})),feedback,edits,currentApprovedRevision:order.customer_approved_revision};
}
