import {z} from 'zod';
import {rows,transaction,Problem} from '../config/db';
import {remoteChannels,withPublishingConfiguration} from './buffer';
import type {PublishingAccount} from '../../../../shared/publishing';
export const accountInput=z.object({skillId:z.string().uuid(),integrationId:z.string().min(1).max(200)});
export async function publishingAccounts(skillId?:string):Promise<PublishingAccount[]>{
 const found=await rows<any>('SELECT id,skill_id skillId,integration_id integrationId,platform,name,enabled,organization_id organizationId,account_type accountType FROM publishing_accounts'+(skillId?' WHERE skill_id=?':'')+' ORDER BY name,id',skillId?[skillId]:[]);
 return found.map(a=>({...a,enabled:!!a.enabled}));
}
export async function bindPublishingAccount(input:z.infer<typeof accountInput>){
 return withPublishingConfiguration(async()=>{
 const channel=(await remoteChannels()).find(c=>c.id===input.integrationId);if(!channel||channel.disabled)throw new Problem(400,channel?.reason||'Kênh không có trong Buffer hoặc chưa hỗ trợ tự đăng');
 return transaction(async cx=>{
  if(!(await rows('SELECT id FROM skill WHERE id=? FOR UPDATE',[input.skillId],cx)).length)throw new Problem(404,'Không tìm thấy hồ sơ');
  const [old]=await rows<any>('SELECT * FROM publishing_accounts WHERE integration_id=? FOR UPDATE',[input.integrationId],cx);
  if(old&&old.skill_id!==input.skillId)throw new Problem(409,'Tài khoản đã gắn hồ sơ khác; không tự chuyển quyền đăng');
  const id=old?.id||crypto.randomUUID();
  if(old&&(old.organization_id!==channel.organizationId||old.platform!==channel.platform||old.account_type!==channel.accountType))throw new Problem(409,'Thông tin kênh Buffer đã đổi; kiểm tra tài khoản trước khi gắn lại');
  await cx.query('INSERT INTO publishing_accounts(id,skill_id,integration_id,platform,name,organization_id,account_type,enabled) VALUES (?,?,?,?,?,?,?,TRUE) ON DUPLICATE KEY UPDATE enabled=TRUE,name=VALUES(name)',[id,input.skillId,channel.id,channel.platform,channel.name,channel.organizationId,channel.accountType]);return {id};
 });
 });
}
export async function disablePublishingAccount(id:string){
 return transaction(async cx=>{
  const [a]=await rows<any>('SELECT id FROM publishing_accounts WHERE id=? FOR UPDATE',[id],cx);if(!a)throw new Problem(404,'Không tìm thấy tài khoản');
  if((await rows("SELECT id FROM publication_attempts WHERE account_id=? AND status IN ('preparing','sending','uncertain','scheduled') LIMIT 1",[id],cx)).length)throw new Problem(409,'Tài khoản đang có lịch đăng; xử lý lịch trước khi ngắt');
  await cx.query('UPDATE publishing_accounts SET enabled=FALSE WHERE id=?',[id]);return {ok:true};
 });
}
