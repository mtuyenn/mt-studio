import {z} from 'zod';
export {z};
export const remoteCustomerSchema=z.object({user_id:z.string().regex(/^\d{1,24}$/),chat_id:z.string().regex(/^\d{1,24}$/),name:z.string().max(240),username:z.string().max(80).nullable(),access:z.enum(['pending','allowed','blocked']),conversation:z.any().nullable().optional()});
export const remoteAssetSchema=z.object({label:z.string().max(200),media:z.string().regex(/^\/media\/uploads\/[\w.-]+$/),kind:z.enum(['image','pdf']),bytes:z.number().int().min(1).max(12*1024*1024),hash:z.string().regex(/^[a-f0-9]{64}$/).optional()});
export const remoteBriefSchema=z.object({channelName:z.string().max(160),channel:z.enum(['TikTok','Facebook','Threads']).nullable(),voice:z.string().max(160),text:z.string().max(60000),instructions:z.string().max(8000),assets:z.array(remoteAssetSchema).max(10)});
export const remoteOrderSchema=z.object({id:z.string().uuid(),number:z.number().int().positive().safe(),customer_id:z.string().regex(/^\d{1,24}$/),status:z.enum(['draft','pending','approved','rejected','cancelled']),brief:remoteBriefSchema,created:z.string()});
export const remoteCareSchema=z.object({orderId:z.string().uuid(),userId:z.string().regex(/^\d{1,24}$/),revision:z.number().int().positive().safe(),action:z.enum(['approve','revision','support','received']),text:z.string().max(10000).default(''),updateId:z.number().int().nonnegative().safe(),messageId:z.number().int().optional()});
export const remoteSyncSchema=z.object({customers:z.array(remoteCustomerSchema).max(10000),orders:z.array(z.object({
 id:z.string().uuid(),number:z.number().int().positive().safe(),customer_id:z.string().regex(/^\d{1,24}$/),status:remoteOrderSchema.shape.status,
 draft_id:z.string().uuid().nullable(),delivery_state:z.enum(['idle','sending','sent','failed','uncertain']),delivery_revision:z.number().int().positive().nullable(),
 customer_approved_revision:z.number().int().positive().nullable(),revision:z.number().int().positive().nullable(),job_status:z.string().nullable(),progress:z.number().nullable(),
 editable:z.boolean(),title:z.string().nullable().optional(),last_edit:z.unknown().optional(),brief:remoteBriefSchema.optional(),created:z.string().optional(),
 archive:z.object({revision:z.number().int().positive(),hash:z.string().regex(/^[a-f0-9]{64}$/),width:z.number().int().positive(),height:z.number().int().positive(),seconds:z.number().positive(),caption:z.string().nullable()}).optional()
 })).max(20000),botId:z.string().regex(/^\d+$/),nextUpdate:z.number().int().nonnegative().safe().optional(),maxNumber:z.number().int().nonnegative().safe()});
