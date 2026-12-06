import type {Channel,Skill} from './types';

export interface TelegramAsset {label:string;media:string;kind:'image'|'pdf';bytes:number}
export interface CustomerAsset extends TelegramAsset {id:string;customer_id:string;created:string}
export interface TelegramHistory {
 videos:{revision:number;width:number;height:number;seconds:number;caption:string|null;delivered_at:string|null;message_id:number|null;created:string;approved:boolean}[];
 feedback:{id:number;revision:number|null;kind:string;body:string|null;created:string}[];
 edits:{id:string;base_revision:number;result_revision:number|null;instruction:string;status:string;error:string|null;created:string}[];
 currentApprovedRevision:number|null;
}
export interface TelegramBrief {channelName:string;channel:Channel|null;voice:string;text:string;instructions:string;assets:TelegramAsset[]}
export type TelegramOrderState='draft'|'pending'|'approved'|'rejected'|'cancelled';
export type TelegramDeliveryState='idle'|'sending'|'sent'|'failed'|'uncertain';
export interface TelegramCustomer {user_id:string;chat_id:string;name:string;username:string|null;access:'pending'|'allowed'|'blocked';skill_id:string|null;created:string;updated:string}
export interface TelegramOrder {
 id:string;number:number;customer_id:string;status:TelegramOrderState;brief:TelegramBrief;draft_id:string|null;
 note:string|null;delivery_state:TelegramDeliveryState;delivery_revision:number|null;delivery_message_id:number|null;delivery_error:string|null;delivered_at:string|null;
 customer_approved_revision:number|null;customer_approved_at:string|null;support_request:{message:string;created:string;answer?:string;repliedAt?:string}|null;
 last_edit?:{id:string;instruction:string;status:'queued'|'ready'|'delivering'|'done'|'failed';error:string|null;result_revision:number|null}|null;
 created:string;updated:string;customer_name:string;username:string|null;customer_access:TelegramCustomer['access'];
 job_status?:'queued'|'running'|'done'|'failed'|null;progress?:number|null;stage?:string|null;job_error?:string|null;revision?:number|null;title?:string|null;
}
export interface TelegramConnection {state:'disconnected'|'connecting'|'connected'|'error';managed:boolean;hasCredential:boolean;error:string|null;lastSyncedAt:string|null}
export interface TelegramStatus {configured:boolean;connected:boolean;username:string|null;accessMode:'open';lastPoll:string|null;error:string|null;vps?:TelegramConnection}
export interface TelegramDashboard {status:TelegramStatus;orders:TelegramOrder[];customers:TelegramCustomer[];skills:Skill[];counts:{all:number;pending:number;production:number;ready:number;sent:number};total:number;page:number;pageSize:number}
export const telegramCode=(order:Pick<TelegramOrder,'number'>)=>'MT-'+String(order.number).padStart(5,'0');
export function telegramOrderLabel(order:TelegramOrder){
 if(order.last_edit?.status==='queued')return 'Đang chỉnh theo yêu cầu khách';
 if(order.last_edit?.status==='ready'||order.last_edit?.status==='delivering')return 'Đang giao bản chỉnh sửa';
 if(order.customer_approved_revision&&order.customer_approved_revision===order.revision)return 'Khách đã duyệt';
 if(order.last_edit?.status==='failed')return 'Yêu cầu sửa cần xử lý';
 if(order.delivery_state==='sent')return order.revision&&order.revision!==order.delivery_revision?'Có bản mới':'Chờ khách duyệt';
 if(order.delivery_state==='sending')return 'Đang gửi MP4';
 if(order.delivery_state==='uncertain')return 'Cần xác nhận gửi';
 if(order.delivery_state==='failed')return 'Gửi chưa thành công';
 if(order.status==='pending')return 'Chờ duyệt';
 if(order.status==='rejected')return 'Đã từ chối';
 if(order.status==='cancelled')return 'Đã hủy';
 if(order.status==='draft')return 'Khách đang nhập';
 if(!order.draft_id)return 'Bản nháp đã được xóa';
 if(order.job_status==='failed')return 'Cần xử lý';
 if(order.job_status==='done')return 'Sẵn sàng gửi';
 if(order.job_status==='queued')return 'Chờ sản xuất';
 return 'Đang sản xuất';
}
export function telegramReviewKeyboard(id:string,revision:number){return {inline_keyboard:[
 [{text:'✅ Duyệt video',callback_data:'approve:'+id+':'+revision},{text:'✏️ Yêu cầu sửa',callback_data:'revise:'+id+':'+revision}],
 [{text:'📥 Tải MP4 gốc 1080p',callback_data:'download:'+id+':'+revision}],
 [{text:'💬 Cần hỗ trợ',callback_data:'support:'+id+':'+revision}],
]};}
