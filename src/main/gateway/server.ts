import {createServer,type IncomingMessage} from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {GatewayStore} from './store';
import {GatewayBot} from './bot';
import {GatewayBackups} from './backups';
import {TelegramApi,TelegramApiError} from '../backend/src/services/telegramApi';
import {z,remoteSyncSchema} from '../backend/src/services/telegramRemoteSchemas';

const hashSchema=z.string().regex(/^[a-f0-9]{64}$/);
const commandSchema=z.object({id:z.string().uuid(),method:z.enum(['sendMessage','sendVideo','sendDocument']),body:z.record(z.string(),z.unknown()),file:hashSchema.optional()});
async function bytes(req:IncomingMessage,max:number){
 const chunks:Buffer[]=[];let size=0;
 for await(const chunk of req){size+=chunk.length;if(size>max)throw Error('Dữ liệu vượt giới hạn.');chunks.push(chunk);}
 return Buffer.concat(chunks);
}
export async function createGateway(options:{root:string;key:string;token?:string;api?:TelegramApi}){
 if(options.key.length<40)throw Error('Cần khóa ghép nối ngẫu nhiên ít nhất 40 ký tự.');
 const store=new GatewayStore(options.root),api=options.api||new TelegramApi(options.token!),bot=new GatewayBot(store,api),backups=new GatewayBackups(options.root);
 const me=await api.call<{id:number;username:string}>('getMe');
 if(store.get('botId')&&store.get('botId')!==String(me.id)){store.close();throw Error('Token khác bot đã ghép nối.');}
 const key=Buffer.from('Bearer '+options.key),controller=new AbortController();
 const server=createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
  const auth=Buffer.from(req.headers.authorization||'');
  const send=(status:number,data:unknown)=>{res.writeHead(status);res.end(JSON.stringify(data));};
  if(auth.length!==key.length||!timingSafeEqual(auth,key)){send(401,{error:'Chưa xác thực'});return;}
  try{
   const route=req.url||'';
   const backupChunk=route.match(/^\/backup-chunks\/([a-f0-9]{64})$/);
   if(backupChunk&&req.method==='PUT'){await backups.put(backupChunk[1],await bytes(req,10*1024*1024));send(200,{ok:true});return;}
   if(backupChunk&&req.method==='GET'){res.setHeader('Content-Type','application/octet-stream');res.end(await backups.chunk(backupChunk[1]));return;}
   if(route==='/backups'&&req.method==='GET'){send(200,{backups:await backups.list()});return;}
   const savedBackup=route.match(/^\/backups\/(backup-\d{13}-[a-f0-9]{8})$/);if(savedBackup&&req.method==='GET'){send(200,await backups.manifest(savedBackup[1]));return;}
   if(req.method==='GET'&&route==='/health'){send(200,{id:store.get('id'),botId:String(me.id),username:me.username,backupVersion:1,accessMode:'open',activated:!!store.get('activated'),lastPoll:store.get('lastPoll')||null,error:store.get('error')||null,pcSeen:store.get('pcSeen')||null,uncertain:Number(store.db.prepare("SELECT COUNT(*) n FROM outbox WHERE status IN ('uncertain','failed')").get()!.n)+Number(store.db.prepare("SELECT COUNT(*) n FROM commands WHERE status IN ('uncertain','failed')").get()!.n)});return;}
   if(req.method==='GET'&&route==='/events'){send(200,{events:store.events()});return;}
   const match=route.match(/^\/files\/([a-f0-9]{64})$/);
   if(match&&req.method==='PUT'){
    const content=await bytes(req,50*1024*1024);if(!content.length||createHash('sha256').update(content).digest('hex')!==match[1])throw Error('SHA-256 tệp không khớp.');
    await bot.saveFile(content);send(200,{ok:true});return;
   }
   if(match&&req.method==='GET'){
    const file=await bot.verifiedFile(match[1]);res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Length',(await stat(file)).size);res.writeHead(200);res.end(await readFile(file));return;
   }
   if(req.method!=='POST'){send(404,{error:'Không có đường dẫn này'});return;}
   const body=JSON.parse((await bytes(req,8*1024*1024)).toString());
   if(route==='/backups'){send(200,await backups.commit(body));return;}
   if(route==='/ack'){
    const id=z.number().int().nonnegative().safe().parse(body.id);store.db.prepare('DELETE FROM events WHERE id<=?').run(id);send(200,{ok:true});return;
   }
   if(route==='/sync'||route==='/activate'){
    const snapshot=remoteSyncSchema.parse(body.snapshot),ack=z.number().int().nonnegative().safe().parse(body.ack);
    if(snapshot.botId!==String(me.id))throw Error('Bot ID không khớp.');
    if(route==='/activate'){
     if(store.get('activated'))throw Error('Gateway đã được ghép nối.');
     const hook=await api.call<{url:string}>('getWebhookInfo');if(hook.url)throw Error('Bot còn webhook, chưa được kích hoạt long polling.');
     await api.call('setMyCommands',{commands:[{command:'start',description:'Menu MT Studio'},{command:'new',description:'Tạo yêu cầu video'},{command:'orders',description:'Đơn của tôi'},{command:'help',description:'Hướng dẫn gửi yêu cầu'},{command:'cancel',description:'Hủy yêu cầu đang nhập'}]});
    }else if(!store.get('activated'))throw Error('Chưa ghép nối với MT Studio.');
    send(200,bot.sync(snapshot,ack,route==='/activate'));return;
   }
   if(route==='/command'){
    const command=commandSchema.parse(body),identity=createHash('sha256').update(JSON.stringify(command)).digest('hex');
    const old=store.db.prepare('SELECT * FROM commands WHERE id=?').get(command.id);
    if(old){
     if(old.hash!==identity)throw Error('Mã gửi bị dùng lại cho nội dung khác.');
     if(old.status==='sent'){send(200,{result:JSON.parse(String(old.result))});return;}
     send(409,{error:old.error||'Lần gửi này đang cần kiểm tra.',ambiguous:['sending','uncertain'].includes(String(old.status))});return;
    }
    if(!store.get('activated'))throw Error('Gateway chưa ghép nối.');
    if(command.method!=='sendMessage'&&!command.file)throw Error('Chưa có tệp để gửi.');
    const file=command.file?await bot.verifiedFile(command.file):undefined;
    const delivery=command.method==='sendVideo'?z.object({orderId:z.string().uuid(),revision:z.number().int().positive().safe()}).optional().parse(command.body.delivery):undefined;
    const video=command.method==='sendVideo'?z.object({width:z.number().positive(),height:z.number().positive(),seconds:z.number().positive()}).optional().parse(command.body.video):undefined;
    if(delivery){const order=store.order(delivery.orderId);if(!order||order.customer_id!==String(command.body.chat_id)||order.status!=='approved')throw Error('Người nhận MP4 không khớp đơn.');}
    // Commit before contacting Telegram. A crash must never cause an automatic second send.
    store.db.prepare("INSERT INTO commands(id,hash,status) VALUES (?,?,'sending')").run(command.id,identity);
    try{
     const b=command.body;let result:any;
     if(command.method==='sendVideo'){
      result=await api.sendVideo(String(b.chat_id),file!,String(b.caption||''),(b.reply_markup||{}) as Record<string,unknown>,video);
     }else if(command.method==='sendDocument')result=await api.sendDocument(String(b.chat_id),file!,String(b.caption||''));
     else result=await api.call('sendMessage',b);
     store.tx(()=>{
      store.db.prepare("UPDATE commands SET status='sent',result=? WHERE id=?").run(JSON.stringify(result),command.id);
      // The PC can go offline immediately after sending. Keep review/download
      // usable without waiting for its next status snapshot.
      if(delivery){const order=store.order(delivery.orderId);order.delivery_state='sent';order.delivery_revision=delivery.revision;order.revision=delivery.revision;order.job_status='done';order._delivered=true;if(video)order.archive={...video,revision:delivery.revision,hash:command.file,caption:null};store.saveOrder(order);}
     });send(200,{result});
    }catch(error){const e=error as TelegramApiError;store.db.prepare('UPDATE commands SET status=?,error=? WHERE id=?').run(e.ambiguous?'uncertain':'failed',e.message,command.id);send(502,{error:e.message,ambiguous:!!e.ambiguous,retryAfter:e.retryAfter});}
    return;
   }
   send(404,{error:'Không có đường dẫn này'});
  }catch(e){send(400,{error:e instanceof z.ZodError?'Dữ liệu đồng bộ không hợp lệ.':e instanceof Error?e.message:'Yêu cầu không hợp lệ.'});}
 });
 server.requestTimeout=210000;
 let loop:Promise<void>|undefined;
 async function poll(){
  while(!controller.signal.aborted){
   try{
    if(!store.get('activated')){await delay(1000);continue;}
    await bot.flush();
    const updates=await api.call<any[]>('getUpdates',{offset:store.get('nextUpdate')||0,timeout:3,limit:50,allowed_updates:['message','callback_query']},15000,controller.signal);
    for(const update of updates){await bot.process(update);store.set('nextUpdate',Math.max(Number(store.get('nextUpdate')||0),update.update_id+1));}
    store.set('lastPoll',new Date().toISOString());store.set('error',null);
   }catch(e){if(controller.signal.aborted)break;store.set('error',e instanceof TelegramApiError?e.message:'Bot tạm mất kết nối; đơn đã lưu vẫn được giữ.');await delay(3000);}
  }
 }
 return {server,store,bot,startPolling(){loop??=poll();},async close(){controller.abort();server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await loop;store.close();}};
}
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
