import type {TelegramBrief,TelegramCustomer,TelegramOrderState} from './telegram';
export type RemoteCustomer=Pick<TelegramCustomer,'user_id'|'chat_id'|'name'|'username'|'access'>&{conversation?:any};
export type RemoteOrder={id:string;number:number;customer_id:string;status:TelegramOrderState;brief:TelegramBrief&{assets:(TelegramBrief['assets'][number]&{hash?:string})[]};created:string};
export interface RemoteCare {orderId:string;userId:string;revision:number;action:'approve'|'revision'|'support'|'received';text:string;updateId:number;messageId?:number}
export interface RemoteEvent {id:number;kind:'customer'|'order'|'care';payload:RemoteCustomer|RemoteOrder|RemoteCare}
export interface RemoteOrderState {id:string;number:number;customer_id:string;status:RemoteOrder['status'];draft_id:string|null;delivery_state:string;delivery_revision:number|null;customer_approved_revision:number|null;revision:number|null;job_status:string|null;progress:number|null;last_edit?:unknown;editable:boolean;title?:string|null;archive?:{revision:number;hash:string;width:number;height:number;seconds:number;caption:string|null};brief?:RemoteOrder['brief'];created?:string}
export interface RemoteSync {customers:RemoteCustomer[];orders:RemoteOrderState[];botId?:string|null;nextUpdate?:number;maxNumber:number}
