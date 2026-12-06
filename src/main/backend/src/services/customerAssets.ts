import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {z} from 'zod';
import type {PoolConnection} from 'mysql2/promise';
import {db,rows,transaction,storage,Problem} from '../config/db';
import {defaultSettings} from '../models/studio';
import {voices} from '../../../../shared/voices';
import type {Skill} from '../../../../shared/types';
import type {CustomerAsset,TelegramCustomer} from '../../../../shared/telegram';

export const customerProfileInput=z.object({name:z.string().trim().min(1).max(240),instructions:z.string().trim().max(12000),settings:z.object({name:z.string().trim().max(160),color:z.string().regex(/^#[0-9a-fA-F]{6}$/),voice:z.string().refine(v=>voices.some(x=>x.id===v)),tone:z.string().max(1000),contact:z.string().max(1000),preferred:z.string().max(3000),avoid:z.string().max(3000),logo:z.string().max(300),dictionary:z.record(z.string().max(100),z.string().max(300)).refine(v=>Object.keys(v).length<=150)} )});
export async function customerWorkspace(id:string,cx:PoolConnection|typeof db=db){
 const [customer]=await rows<TelegramCustomer>('SELECT user_id,chat_id,name,username,access,skill_id,created,updated FROM telegram_customers WHERE user_id=?',[id],cx);
 if(!customer)throw new Problem(404,'Không tìm thấy khách');
 const [profile]=customer.skill_id?await rows<Skill>('SELECT * FROM skill WHERE id=?',[customer.skill_id],cx):[];
 return {customer,profile:profile||null,assets:await rows<CustomerAsset>('SELECT * FROM customer_assets WHERE customer_id=? ORDER BY created DESC,id DESC',[id],cx)};
}
export async function saveCustomerProfile(id:string,input:unknown){
 const value=customerProfileInput.parse(input);
 return transaction(async cx=>{
  const [customer]=await rows<TelegramCustomer>('SELECT * FROM telegram_customers WHERE user_id=? FOR UPDATE',[id],cx);
  if(!customer)throw new Problem(404,'Không tìm thấy khách');
  const [old]=customer.skill_id?await rows<Skill>('SELECT * FROM skill WHERE id=? FOR UPDATE',[customer.skill_id],cx):[];
  if(value.settings.logo&&value.settings.logo!==old?.settings.logo){
   const [asset]=await rows<CustomerAsset>("SELECT * FROM customer_assets WHERE customer_id=? AND media=? AND kind='image'",[id,value.settings.logo],cx);
   if(!asset)throw new Problem(400,'Chọn logo từ kho tư liệu của đúng khách');
  }
  const [shared]=old?await rows<{n:number}>('SELECT COUNT(*) n FROM telegram_customers WHERE skill_id=? AND user_id<>?',[old.id,id],cx):[{n:0}];
  const skillId=old&&!shared.n?old.id:crypto.randomUUID();
  const settings={...defaultSettings,...old?.settings,...value.settings};
  await cx.query('INSERT INTO skill(id,name,instructions,settings) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),instructions=VALUES(instructions),settings=VALUES(settings)',[skillId,value.name,value.instructions||'Follow this customer\'s brand settings and the current project brief.',JSON.stringify(settings)]);
  await cx.query('UPDATE telegram_customers SET skill_id=? WHERE user_id=?',[skillId,id]);
  return {id:skillId};
 });
}
export async function ownedCustomerAssets(customer:string,ids:string[],cx:PoolConnection|typeof db=db){
 if(!ids.length)return [];
 if(ids.length>10||new Set(ids).size!==ids.length)throw new Problem(400,'Chọn tối đa 10 tư liệu khác nhau');
 const assets=await rows<CustomerAsset>('SELECT * FROM customer_assets WHERE customer_id=? AND id IN ('+ids.map(()=>'?').join(',')+')',[customer,...ids],cx);
 if(assets.length!==ids.length)throw new Problem(400,'Tư liệu không thuộc khách của đơn này');
 return ids.map(id=>assets.find(a=>a.id===id)!);
}
export async function registerCustomerAsset(id:string,file:{filename:string;originalname:string;size:number}){
 await customerWorkspace(id);
 const location=path.resolve(storage,'uploads',file.filename),root=path.resolve(storage,'uploads')+path.sep;
 if(!location.startsWith(root))throw new Problem(400,'Đường dẫn tư liệu không hợp lệ');
 const bytes=await readFile(location);let kind:CustomerAsset['kind'];
 if(bytes.subarray(0,5).toString()==='%PDF-')kind='pdf';
 else if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes[0]===255&&bytes[1]===216&&bytes[2]===255||bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')kind='image';
 else throw new Problem(400,'Chỉ nhận ảnh JPG/PNG/WEBP hoặc PDF hợp lệ');
 if(bytes.length>12*1024*1024)throw new Problem(413,'Tư liệu tối đa 12 MB');
 const label=Buffer.from(file.originalname,'latin1').toString('utf8').slice(0,200),assetId=crypto.randomUUID();
 await db.query('INSERT INTO customer_assets(id,customer_id,label,media,kind,bytes) VALUES (?,?,?,?,?,?)',[assetId,id,label,'/media/uploads/'+file.filename,kind,bytes.length]);
 return assetId;
}
export async function keepOrderAsset(customer:string,orderId:string,media:string){
 const [order]=await rows<{brief:{assets:CustomerAsset[]}}>('SELECT brief FROM telegram_orders WHERE id=? AND customer_id=?',[orderId,customer]);
 const source=order?.brief.assets.find(a=>a.media===media);
 if(!source)throw new Problem(404,'Tư liệu không thuộc đơn của khách này');
 const [existing]=await rows<CustomerAsset>('SELECT * FROM customer_assets WHERE customer_id=? AND media=?',[customer,media]);
 if(existing)return existing.id;
 const id=crypto.randomUUID();
 await readFile(path.join(storage,media.slice(7)));
 await db.query('INSERT INTO customer_assets(id,customer_id,label,media,kind,bytes) VALUES (?,?,?,?,?,?)',[id,customer,source.label,media,source.kind,source.bytes]);
 return id;
}
