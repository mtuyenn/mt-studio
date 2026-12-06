import {Router} from 'express';
import {z} from 'zod';
import {telegramDashboard,telegramOrder,telegramCustomerAccess,telegramCustomerProfile,approveTelegramOrder,rejectTelegramOrder} from '../models/telegram';
import {telegramStatus,telegramClient,syncTelegramNow} from '../services/telegramBot';
import {ensureTelegramConnection} from '../services/telegramConnection';
import {sendTelegramVideo,telegramVideo,confirmTelegramDelivery,preserveKnownDelivery} from '../services/telegramDelivery';
import {replyTelegramSupport} from '../services/telegramCare';
import {customerWorkspace,saveCustomerProfile,registerCustomerAsset,keepOrderAsset} from '../services/customerAssets';
import {telegramHistory} from '../services/telegramHistory';
import {customerDeliveryBundle,verifiedDeliveryFile} from '../services/deliveryBundle';
import {upload} from '../middlewares/upload';
import {rows,db,storage,Problem} from '../config/db';
import path from 'node:path';
import {rm} from 'node:fs/promises';
import {removeUnused} from '../services/retention';

export const telegramRoutes=Router();
const id=z.string().uuid();
telegramRoutes.get('/',async(req,res)=>res.json({...await telegramDashboard(req.query),status:await telegramStatus()}));
telegramRoutes.post('/connection',async(req,res)=>{
 const input=z.object({password:z.string().min(1).max(256).optional(),remember:z.boolean().default(true)}).parse(req.body||{});
 await ensureTelegramConnection(input);res.json(await syncTelegramNow());
});
telegramRoutes.get('/customers',async(req,res)=>{
 const q=z.object({q:z.string().trim().max(200).default(''),page:z.coerce.number().int().min(1).max(100000).default(1)}).parse(req.query),match='%'+q.q.replace(/[!%_]/g,c=>'!'+c)+'%';
 const where="(c.name LIKE ? ESCAPE '!' OR c.username LIKE ? ESCAPE '!' OR c.user_id LIKE ? ESCAPE '!' OR s.name LIKE ? ESCAPE '!')",args=[match,match,match,match];
 const [total]=await rows<{n:number}>('SELECT COUNT(*) n FROM telegram_customers c LEFT JOIN skill s ON s.id=c.skill_id WHERE '+where,args);
 const customers=await rows('SELECT c.user_id,c.name,c.username,c.access,c.skill_id,c.created,s.name profile_name FROM telegram_customers c LEFT JOIN skill s ON s.id=c.skill_id WHERE '+where+' ORDER BY c.created DESC,c.user_id LIMIT 30 OFFSET ?',[...args,(q.page-1)*30]);
 res.json({customers,total:total.n,page:q.page,pageSize:30});
});
telegramRoutes.get('/customers/:id/workspace',async(req,res)=>res.json(await customerWorkspace(z.string().regex(/^\d{1,24}$/).parse(req.params.id))));
telegramRoutes.put('/customers/:id/profile',async(req,res)=>res.json(await saveCustomerProfile(z.string().regex(/^\d{1,24}$/).parse(req.params.id),req.body)));
telegramRoutes.post('/customers/:id/assets',upload(0).single('file'),async(req,res)=>{
 if(!req.file)throw new Problem(400,'Chọn tư liệu để tải lên');
 try{res.status(201).json({id:await registerCustomerAsset(z.string().regex(/^\d{1,24}$/).parse(req.params.id),req.file)});}
 catch(e){await rm(path.join(storage,'uploads',req.file.filename),{force:true});throw e;}
});
telegramRoutes.post('/customers/:id/assets/from-order',async(req,res)=>{
 const customer=z.string().regex(/^\d{1,24}$/).parse(req.params.id),value=z.object({orderId:z.string().uuid(),media:z.string().regex(/^\/media\/uploads\/[\w.-]+$/)}).parse(req.body);
 res.json({id:await keepOrderAsset(customer,value.orderId,value.media)});
});
telegramRoutes.delete('/customers/:id/assets/:asset',async(req,res)=>{
 const customer=z.string().regex(/^\d{1,24}$/).parse(req.params.id),asset=id.parse(req.params.asset);
 const [saved]=await rows<{media:string}>('SELECT media FROM customer_assets WHERE id=? AND customer_id=?',[asset,customer]);
 if(!saved)throw new Problem(404,'Không tìm thấy tư liệu của khách');
 await db.query('DELETE FROM customer_assets WHERE id=? AND customer_id=?',[asset,customer]);
 await removeUnused([saved.media]);res.json({ok:true});
});
telegramRoutes.get('/orders/:id',async(req,res)=>res.json(await telegramOrder(id.parse(req.params.id))));
telegramRoutes.put('/customers/:id',async(req,res)=>{
 const userId=z.string().regex(/^\d{1,24}$/).parse(req.params.id);
 const value=z.object({access:z.enum(['allowed','blocked']).optional(),skillId:z.string().uuid().nullable().optional()}).parse(req.body);
 if(value.access!==undefined)await telegramCustomerAccess(userId,value.access);
 if(value.skillId!==undefined)await telegramCustomerProfile(userId,value.skillId);
 res.json({ok:true});
});
telegramRoutes.post('/orders/:id/approve',async(req,res)=>{
 const value=z.object({channelName:z.string().trim().min(1).max(160),channel:z.enum(['TikTok','Facebook','Threads']),voice:z.string().min(1),instructions:z.string().trim().max(8000).optional(),skillId:z.string().uuid().nullable().optional(),assetIds:z.array(z.string().uuid()).max(10).optional()}).parse(req.body);
 res.json(await approveTelegramOrder(id.parse(req.params.id),value));
});
telegramRoutes.post('/orders/:id/reject',async(req,res)=>{const {note}=z.object({note:z.string().trim().max(1000).default('')}).parse(req.body);await rejectTelegramOrder(id.parse(req.params.id),note);res.json({ok:true});});
telegramRoutes.get('/orders/:id/video',async(req,res)=>{const revision=z.coerce.number().int().positive().parse(req.query.revision);const {file}=await telegramVideo(id.parse(req.params.id),revision);res.sendFile(file);});
telegramRoutes.post('/orders/:id/send',async(req,res)=>{const value=z.object({expectedRevision:z.number().int().positive(),resendUncertain:z.boolean().default(false)}).parse(req.body);res.json(await sendTelegramVideo(id.parse(req.params.id),value.expectedRevision,telegramClient(),value.resendUncertain));});
telegramRoutes.post('/orders/:id/confirm-delivery',async(req,res)=>{const {expectedRevision}=z.object({expectedRevision:z.number().int().positive()}).parse(req.body);res.json(await confirmTelegramDelivery(id.parse(req.params.id),expectedRevision));});
telegramRoutes.post('/orders/:id/support-reply',async(req,res)=>{const value=z.object({message:z.string().trim().min(1).max(4000),expectedCreated:z.string().min(1)}).parse(req.body);await replyTelegramSupport(id.parse(req.params.id),value.message,value.expectedCreated);res.json({ok:true});});
telegramRoutes.get('/orders/:id/history',async(req,res)=>{const orderId=id.parse(req.params.id);await preserveKnownDelivery(orderId);res.json(await telegramHistory(orderId));});
telegramRoutes.get('/orders/:id/deliveries/:revision/video',async(req,res)=>{
 const v=await verifiedDeliveryFile(id.parse(req.params.id),z.coerce.number().int().positive().parse(req.params.revision));
 if(req.query.download==='1')res.download(v.file,'MT-Studio-r'+v.revision+'.mp4');else res.sendFile(v.file);
});
telegramRoutes.get('/orders/:id/bundle',async(req,res)=>{
 const revision=z.coerce.number().int().positive().parse(req.query.revision),bytes=await customerDeliveryBundle(id.parse(req.params.id),revision);
 res.set('Content-Type','application/zip').set('Content-Disposition','attachment; filename="MT-Studio-r'+revision+'.zip"').send(bytes);
});
