import {createCipheriv,createDecipheriv,createHash,hkdfSync,randomBytes} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {readFile,writeFile,mkdtemp,open,rm,mkdir,stat} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import os from 'node:os';
const run=promisify(execFile);
export let backupTransferProgress:{id:string;phase:'compressing'|'uploading'|'verified'|'failed';sentBytes:number;totalBytes:number}|null=null;
const key=(secret:string,salt:Buffer)=>hkdfSync('sha256',secret,salt,'MTStudio encrypted project backup v1',32);
async function request(route:string,method='GET',body?:Buffer|string){
 const base=new URL(process.env.TELEGRAM_BRIDGE_URL||'');if(base.protocol!=='http:'||!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Backup VPS phải đi qua cầu nối SSH loopback');
 const secret=process.env.TELEGRAM_BRIDGE_KEY||'';if(secret.length<40)throw Error('Thiếu khóa ghép nối để mã hóa backup');
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await fetch(base.origin+route,{method,headers:{Authorization:'Bearer '+secret,'Content-Type':Buffer.isBuffer(body)?'application/octet-stream':'application/json'},body:Buffer.isBuffer(body)?new Uint8Array(body).buffer:body,signal:AbortSignal.timeout(60000)});
   if(response.ok)return response;
   const value=await response.json().catch(()=>({error:'HTTP '+response.status}));
   if(attempt===2||![502,503,504,429].includes(response.status))throw Object.assign(Error('VPS backup '+route.split('/')[1]+': '+String(value.error||response.status).slice(0,200)),{terminal:true});
  }catch(error){if(attempt===2||(error as any).terminal)throw error;const {ensureTelegramConnection}=await import('./telegramConnection');await ensureTelegramConnection();}
  await new Promise(r=>setTimeout(r,500*(attempt+1)));
 }
 throw Error('VPS backup chưa hoàn tất');
}
export async function mirrorBackupToVps(directory:string,onUploadReady?:()=>void){
 if((process.env.TELEGRAM_BRIDGE_KEY||'').length<40)throw Error('Thiếu khóa ghép nối để mã hóa backup');
 const {ensureTelegramConnection}=await import('./telegramConnection');await ensureTelegramConnection();
 const health=await (await request('/health')).json();if(health.backupVersion!==1)throw Error('Cần cập nhật gateway/relay trước khi sao lưu VPS');
 const work=await mkdtemp(path.join(os.tmpdir(),'studio-backup-transfer-'));
 backupTransferProgress={id:path.basename(directory),phase:'compressing',sentBytes:0,totalBytes:0};
 try{
  const archive=path.join(work,'project.tgz'),encrypted=path.join(work,'project.enc'),salt=randomBytes(32),iv=randomBytes(12);
  await run('tar',['-czf',archive,'-C',directory,'.'],{windowsHide:true,timeout:300000});
  const cipher=createCipheriv('aes-256-gcm',key(process.env.TELEGRAM_BRIDGE_KEY||'',salt),iv);await pipeline(createReadStream(archive),cipher,createWriteStream(encrypted,{flags:'wx',mode:0o600}));
  backupTransferProgress.phase='uploading';backupTransferProgress.totalBytes=(await stat(encrypted)).size;onUploadReady?.();
  const chunks:{hash:string;bytes:number}[]=[],file=await open(encrypted,'r');
  try{for(;;){const buffer=Buffer.alloc(256*1024),{bytesRead}=await file.read(buffer,0,buffer.length,null);if(!bytesRead)break;const bytes=buffer.subarray(0,bytesRead),hash=createHash('sha256').update(bytes).digest('hex');await request('/backup-chunks/'+hash,'PUT',bytes);chunks.push({hash,bytes:bytesRead});backupTransferProgress.sentBytes+=bytesRead;}}finally{await file.close();}
  const envelope={version:1,id:path.basename(directory),created:new Date().toISOString(),salt:salt.toString('hex'),iv:iv.toString('hex'),tag:cipher.getAuthTag().toString('hex'),chunks};
  const verified=await (await request('/backups','POST',JSON.stringify(envelope))).json();if(!verified.verified||verified.id!==envelope.id||verified.chunks!==chunks.length)throw Error('VPS chưa xác nhận đầy đủ backup');
  await writeFile(path.join(directory,'mirrored.json'),JSON.stringify({destination:'telegram-vps',verifiedAt:new Date().toISOString(),...verified}));backupTransferProgress.phase='verified';return verified;
 }catch(error){backupTransferProgress.phase='failed';throw error;}
 finally{if(path.dirname(work)!==os.tmpdir())throw Error('Invalid backup transfer path');await rm(work,{recursive:true,force:true});}
}
export async function downloadBackupFromVps(id:string,destination:string){
 if(!/^backup-\d{13}-[a-f0-9]{8}$/.test(id))throw Error('Invalid backup id');
 const {ensureTelegramConnection}=await import('./telegramConnection');await ensureTelegramConnection();
 const work=await mkdtemp(path.join(os.tmpdir(),'studio-backup-download-'));
 try{
  const manifest=await (await request('/backups/'+id)).json();if(manifest.id!==id||!Array.isArray(manifest.chunks))throw Error('Invalid backup envelope');
  const encrypted=path.join(work,'project.enc'),handle=await open(encrypted,'wx');
  try{for(const chunk of manifest.chunks){if(!/^[a-f0-9]{64}$/.test(chunk.hash))throw Error('Invalid chunk hash');const bytes=Buffer.from(await (await request('/backup-chunks/'+chunk.hash)).arrayBuffer());if(bytes.length!==chunk.bytes||createHash('sha256').update(bytes).digest('hex')!==chunk.hash)throw Error('Backup chunk hỏng');await handle.write(bytes);}}finally{await handle.close();}
  const archive=path.join(work,'project.tgz'),decipher=createDecipheriv('aes-256-gcm',key(process.env.TELEGRAM_BRIDGE_KEY||'',Buffer.from(manifest.salt,'hex')),Buffer.from(manifest.iv,'hex'));decipher.setAuthTag(Buffer.from(manifest.tag,'hex'));await pipeline(createReadStream(encrypted),decipher,createWriteStream(archive,{flags:'wx'}));
  const listing=await run('tar',['-tzf',archive],{windowsHide:true,maxBuffer:10000000});if(listing.stdout.split(/\r?\n/).filter(Boolean).some(file=>path.isAbsolute(file)||file.split(/[\\/]/).includes('..')))throw Error('Archive chứa đường dẫn không hợp lệ');
  await mkdir(destination,{recursive:false});await run('tar',['-xzf',archive,'-C',destination],{windowsHide:true,timeout:300000});return destination;
 }finally{if(path.dirname(work)!==os.tmpdir())throw Error('Invalid backup download path');await rm(work,{recursive:true,force:true});}
}
