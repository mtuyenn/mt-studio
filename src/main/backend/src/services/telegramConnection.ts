import ssh2 from 'ssh2';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {Problem} from '../config/db';
import {hasTelegramCredential,loadTelegramCredential,saveTelegramCredential} from './telegramCredential';
import {createLocalRelay,ttyTransport} from '../../../gateway/ssh-relay.mjs';
import type {TelegramConnection} from '../../../../shared/telegram';

const {Client}=ssh2;
let state:TelegramConnection['state']='disconnected',error:string|null=null,managed=false,connecting:Promise<void>|undefined;
let session:InstanceType<typeof Client>|undefined,relay:ReturnType<typeof createLocalRelay>|undefined,lastSyncedAt:string|null=null;
export function telegramSynced(){lastSyncedAt=new Date().toISOString();}
export async function telegramConnectionStatus():Promise<TelegramConnection>{return {state,managed,hasCredential:await hasTelegramCredential(),error,lastSyncedAt};}
function options(){
 const url=new URL(process.env.TELEGRAM_BRIDGE_URL||'http://127.0.0.1:4411');
 if(url.protocol!=='http:'||!['127.0.0.1','localhost'].includes(url.hostname)||url.pathname!=='/'||url.search||url.hash)throw new Problem(400,'Địa chỉ nhận đơn trên máy chưa hợp lệ.');
 const host=process.env.TELEGRAM_SSH_HOST||'us4.nodaroo.fun',port=Number(process.env.TELEGRAM_SSH_PORT||26902),username=process.env.TELEGRAM_SSH_USER||'root';
 if(!/^[a-zA-Z0-9.-]+$/.test(host)||!Number.isInteger(port)||port<1||port>65535||!/^\w+$/.test(username))throw new Problem(400,'Cấu hình VPS chưa hợp lệ.');
 return {url,host,port,username,key:process.env.TELEGRAM_BRIDGE_KEY||''};
}
async function probe(){
 const {url,key}=options();if(key.length<40)return false;
 try{const r=await fetch(url.origin+'/health',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(2000)});const h=await r.json();return r.ok&&typeof h.id==='string'&&typeof h.botId==='string';}catch{return false;}
}
export async function trustedSSHKeys(host:string,port:number){
 const names=port===22?[host,'['+host+']:22']:['['+host+']:'+port];
 let source:string;try{source=await readFile(process.env.TELEGRAM_SSH_KNOWN_HOSTS||path.join(os.homedir(),'.ssh','known_hosts'),'utf8');}catch{throw new Problem(400,'Chưa có dấu vân tay VPS được tin cậy trên máy này.');}
 const keys=new Set<string>();
 for(const line of source.split(/\r?\n/)){
  const [hosts,algorithm,key]=line.trim().split(/\s+/);if(!hosts||hosts.startsWith('#')||hosts.startsWith('@')||!algorithm||!key)continue;
  const matches=hosts.split(',').some(entry=>names.some(name=>{
   if(entry===name)return true;
   if(!entry.startsWith('|1|'))return false;
   const [,version,salt,expected]=entry.split('|');if(version!=='1'||!salt||!expected)return false;
   const actual=createHmac('sha1',Buffer.from(salt,'base64')).update(name).digest(),hash=Buffer.from(expected,'base64');return hash.length===actual.length&&timingSafeEqual(hash,actual);
  }));
  if(matches)keys.add(createHash('sha256').update(Buffer.from(key,'base64')).digest('hex'));
 }
 if(!keys.size)throw new Problem(400,'Chưa có dấu vân tay VPS đúng cổng SSH. Cần xác nhận máy chủ trước khi kết nối.');
 return keys;
}
function teardown(){const previousRelay=relay,previousSession=session;relay=undefined;session=undefined;managed=false;previousRelay?.fail();previousRelay?.server.closeAllConnections();previousRelay?.server.close();previousSession?.end();}
async function verifyPassword(password:string){
 const config=options(),trusted=await trustedSSHKeys(config.host,config.port),client=new Client();
 await new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>{client.end();reject(new Problem(503,'Chưa xác thực được mật khẩu VPS.'));},20000);
  client.once('ready',()=>{clearTimeout(timer);client.end();resolve();});
  client.once('error',()=>{clearTimeout(timer);client.end();reject(new Problem(403,'Chưa xác thực được mật khẩu VPS. Kiểm tra lại mật khẩu.'));});
  client.connect({host:config.host,port:config.port,username:config.username,password,hostHash:'sha256',hostVerifier:(hash:string)=>trusted.has(hash),readyTimeout:15000});
 });
}
export async function ensureTelegramConnection(input:{password?:string;remember?:boolean}={}){
 if(connecting)return connecting;
 connecting=(async()=>{
  // Bulk video/backup frames share this SSH channel. A short HTTP health probe
  // queued behind a large frame is not evidence that the transport is dead.
  // The SSH/channel close, error and keepalive handlers own reconnection.
  if(managed&&state==='connected'&&session&&relay?.server.listening){
   if(input.password){await verifyPassword(input.password);if(input.remember)await saveTelegramCredential(input.password);}
   return;
  }
  if(await probe()){
   state='connected';error=null;
   if(input.password){await verifyPassword(input.password);if(input.remember)await saveTelegramCredential(input.password);}
   return;
  }
  state='connecting';error=null;
  try{
   // A live SSH transport may remain after its upstream gateway stopped.
   // Release its local listener before rebuilding the managed connection.
   if(relay||session)teardown();
   const config=options(),password=input.password||await loadTelegramCredential();
   if(!password)throw new Problem(400,'Nhập mật khẩu VPS để kết nối và lấy đơn.');
   const trusted=await trustedSSHKeys(config.host,config.port),client=new Client();session=client;
   await new Promise<void>((resolve,reject)=>{
    let finished=false,prepared=false,banner='';
    const timer=setTimeout(()=>fail('VPS chưa mở được kết nối nhận đơn. Thử kết nối lại.'),30000);
    function fail(message:string){
     state='error';error=message;
     if(!finished){finished=true;clearTimeout(timer);teardown();reject(new Problem(503,message));}
     else teardown();
    }
    client.once('error',(e:any)=>fail(e.level==='client-authentication'?'Mật khẩu VPS chưa đúng. Hãy nhập lại.':e.message?.includes('Host denied')?'Dấu vân tay VPS không khớp máy chủ đã tin cậy.':'Mất kết nối VPS. Kiểm tra mạng rồi thử lại.'));
    client.once('close',()=>{if(session===client)fail('Kết nối VPS đã đóng. Bấm Lấy đơn từ Telegram để kết nối lại.');});
    client.once('ready',()=>{
     client.shell({term:'xterm',cols:120,rows:40},(e,channel)=>{
      if(e){fail('VPS chưa mở được shell nhận đơn.');return;}
      channel.stderr.resume();
      channel.on('data',(part:Buffer)=>{
       if(prepared)return;banner+=part.toString();
       if(new RegExp(config.username+'@[^\\r\\n]{1,180}#\\s*$').test(banner.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,''))){prepared=true;channel.write('stty -echo; exec node /root/mt-studio-bot/ssh-relay.mjs --remote\r');}
       if(banner.length>8192)fail('VPS chưa khởi động đúng bộ kết nối nhận đơn.');
      });
      const transport=ttyTransport(channel,channel);
      relay=createLocalRelay({...transport,key:config.key,onReady:()=>{
       if(finished)return;finished=true;clearTimeout(timer);state='connected';managed=true;error=null;resolve();
      },onFailure:()=>{if(session===client)fail('Đường kết nối VPS bị gián đoạn. Bấm Lấy đơn từ Telegram để nối lại.');}});
      relay.server.once('error',()=>fail('Cổng kết nối trên máy đang được sử dụng. Đóng cầu nối cũ rồi thử lại.'));
      relay.server.listen(Number(config.url.port||80),'127.0.0.1');
     });
    });
    client.connect({host:config.host,port:config.port,username:config.username,password,hostHash:'sha256',hostVerifier:(hash:string)=>trusted.has(hash),readyTimeout:20000,keepaliveInterval:30000,keepaliveCountMax:3});
   });
   if(input.password&&input.remember)await saveTelegramCredential(input.password);
  }catch(e){state='error';error=e instanceof Problem?e.message:'Chưa kết nối được VPS.';throw e instanceof Problem?e:new Problem(503,error);}
 })();
 try{await connecting;}finally{connecting=undefined;}
}
export function stopTelegramConnection(){state='disconnected';teardown();}
