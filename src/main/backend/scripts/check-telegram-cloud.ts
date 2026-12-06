import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {db as actualDB,storage,Problem,origin,port} from '../src/config/db';
import {ffmpeg} from '../src/config/media';
import {createGateway} from '../../gateway/server';
import {TelegramApi,TelegramApiError} from '../src/services/telegramApi';

const prefix='cloud_'+crypto.randomUUID().replaceAll('-','').slice(0,10)+'_';
const tables=['draft_revisions','publication_attempts','drafts','jobs','sources','skill','telegram_customers','telegram_orders','telegram_state','telegram_updates','telegram_outbox','telegram_deliveries','telegram_edits','telegram_feedback','customer_assets','telegram_remote_state','telegram_remote_events'];
const tablePattern=new RegExp('\\b('+tables.join('|')+')\\b','g');
const sql=(q:string)=>q.replace(tablePattern,n=>prefix+n);
const db:any={query:(q:string,args?:unknown[])=>actualDB.query(sql(q),args),getConnection:async()=>{const cx=await actualDB.getConnection();return {query:(q:string,args?:unknown[])=>cx.query(sql(q),args),beginTransaction:()=>cx.beginTransaction(),commit:()=>cx.commit(),rollback:()=>cx.rollback(),release:()=>cx.release()};}};
const rows=async<T=any>(q:string,args:unknown[]=[],cx:any=db):Promise<T[]>=>{const [v]=await cx.query(q,args);return v as T[];};
const transaction=async<T>(fn:(cx:any)=>Promise<T>)=>{const cx=await db.getConnection();try{await cx.beginTransaction();const v=await fn(cx);await cx.commit();return v;}catch(e){await cx.rollback();throw e;}finally{cx.release();}};
mock.module('../src/config/db.ts',{exports:{db,rows,transaction,storage,Problem,origin,port}});
const {TelegramRemoteBridge,RemoteTelegramApi}=await import('../src/services/telegramRemote');
const {approveTelegramOrder,telegramOrder}=await import('../src/models/telegram');
const {detail}=await import('../src/models/studio');
const {sendTelegramVideo}=await import('../src/services/telegramDelivery');
const {maintainTelegramCare}=await import('../src/services/telegramCare');
const {defaultVoice}=await import('../../../shared/voices');
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1kAAAAASUVORK5CYII=','base64');
class FakeTelegram extends TelegramApi {
 videos:Buffer[]=[];documents:Buffer[]=[];messages:any[]=[];downloads=0;ambiguous=false;
 constructor(){super('fixture');}
 override async call<T=any>(method:string,body:any={}):Promise<T>{if(method==='getMe')return {id:123456789,username:'fixture_bot'} as T;if(method==='getWebhookInfo')return {url:''} as T;if(method==='sendMessage')this.messages.push(body);return {message_id:987} as T;}
 override async download(){this.downloads++;return image;}
 override async sendVideo(_chat:string,file:string,_caption:string,_markup:any,_video?:any){this.videos.push(await readFile(file));if(this.ambiguous)throw new TelegramApiError('fixture ambiguous',true);return {message_id:988};}
 override async sendDocument(_chat:string,file:string,_caption:string){this.documents.push(await readFile(file));return {message_id:989};}
}
const fake=new FakeTelegram(),root=await mkdtemp(path.join(os.tmpdir(),'mt-cloud-')),key='fixture-'+crypto.randomUUID()+crypto.randomUUID();
let app=await createGateway({root,key,api:fake});await new Promise<void>(r=>app.server.listen(0,'127.0.0.1',r));
const url=()=> 'http://127.0.0.1:'+(app.server.address() as any).port;
let client=new RemoteTelegramApi(url(),key),bridge=new TelegramRemoteBridge(client);
const user=String(7000000000+Math.floor(Math.random()*10000000)),other=String(Number(user)+1);
let updateId=1;const files:string[]=[],created:string[]=[];
const msg=(text:string,extra:any={},who=user)=>({update_id:updateId++,message:{chat:{id:who,type:'private'},from:{id:who,first_name:'Cloud customer'},text,...extra}});
const cb=(data:string,who=user)=>({update_id:updateId++,callback_query:{id:'callback-'+updateId,from:{id:who,first_name:'Cloud customer'},data,message:{message_id:988,chat:{id:who,type:'private'}}}});
const count=async(table:string)=>Number((await rows('SELECT COUNT(*) n FROM '+table))[0].n);
const output=path.join(storage,'exports',prefix+'video.mp4');
try{
 for(const table of tables){await actualDB.query('CREATE TABLE '+prefix+table+' LIKE '+table);created.push(table);}
 await db.query('INSERT INTO telegram_state(id,bot_id,next_update) VALUES (1,?,0)',['123456789']);
 await db.query("INSERT INTO telegram_customers(user_id,chat_id,name,access) VALUES (?,?,?,'allowed')",[user,user,'Cloud fixture']);
 assert.equal(app.store.get('activated'),undefined);
 const unauth=await fetch(url()+'/health');assert.equal(unauth.status,401);
 await bridge.connect();assert.equal(app.store.get('activated'),true);assert.equal(app.store.customer(user).access,'allowed');
 const gatewayId=app.store.get('id');
 // No PC calls while the customer enters and submits a full order.
 await app.bot.process(msg('/new'));
 const orderId=app.store.orders(user)[0].id;
 await app.bot.process(cb('submit:'+orderId));assert.equal(app.store.order(orderId).status,'draft');
 await app.bot.process(cb('platform:'+orderId+':Facebook'));
 const content=msg('Video marketing giới thiệu cà phê, 8 giây; mời nhắn tin.');await app.bot.process(content);await app.bot.process(content);
 const photo=msg('',{photo:[{file_id:'fixture-image',file_size:image.length}],caption:'Ảnh sản phẩm'});await app.bot.process(photo);await app.bot.process(photo);
 assert.equal(fake.downloads,1);assert.equal(app.store.order(orderId).brief.assets.length,1);
 files.push(path.join(storage,'uploads',path.basename(app.store.order(orderId).brief.assets[0].media)));
 await app.bot.process(cb('review:'+orderId));
 const submit=cb('submit:'+orderId);await app.bot.process(submit);await app.bot.process(submit);
 assert.equal(await count('telegram_orders'),0,'PC was offline while the gateway persisted the request');

 const legacyUser=String(Number(user)+1000),blockedUser=String(Number(user)+1001);
 app.store.saveCustomer({user_id:legacyUser,chat_id:legacyUser,name:'Legacy pending',username:null,access:'pending',conversation:null});
 app.store.event('customer',{user_id:legacyUser,chat_id:legacyUser,name:'Legacy pending',username:null,access:'pending'});
 app.store.saveCustomer({user_id:blockedUser,chat_id:blockedUser,name:'Blocked',username:null,access:'blocked',conversation:null});
 await db.query("INSERT INTO telegram_customers(user_id,chat_id,name,access) VALUES (?,?,?,'blocked')",[blockedUser,blockedUser,'Blocked']);
 // Restart the cloud before the PC returns: order, assets and unacked events survive.
 await app.close();app=await createGateway({root,key,api:fake});await new Promise<void>(r=>app.server.listen(0,'127.0.0.1',r));
 client=new RemoteTelegramApi(url(),key);bridge=new TelegramRemoteBridge(client);await bridge.connect();assert.equal(app.store.get('id'),gatewayId);
 assert.equal(app.store.customer(legacyUser).access,'allowed','persisted pending contacts migrate to open access');
 assert.equal(app.store.customer(blockedUser).access,'blocked');
 assert.equal((app.store.events().find(e=>e.kind==='customer'&&(e.payload as any).user_id===legacyUser)!.payload as any).access,'allowed','queued legacy contact events are migrated too');
 app.bot.sync({customers:[{user_id:legacyUser,chat_id:legacyUser,name:'Legacy pending',username:null,access:'pending'}],orders:[],maxNumber:0,botId:'123456789'},0);
 assert.equal(app.store.customer(legacyUser).access,'allowed','a rolling-update PC cannot restore the old pending gate');

 const events=app.store.events();await bridge.pull();await bridge.pull();for(const event of events)await bridge.ingest(event);
 assert.equal(await count('telegram_orders'),1);assert.equal(await count('jobs'),0,'syncing never approves or starts a video');
 const o=await telegramOrder(orderId);assert.equal(o.status,'pending');assert.equal(o.brief.channel,'Facebook');assert.deepEqual(await readFile(files[0]),image);
 const approved=await approveTelegramOrder(orderId,{channelName:'Coffee fixture'}),d=await detail(approved.draftId);
 assert.equal(d.channel,'Facebook');assert.equal(d.sources.length,2);assert.equal(await count('jobs'),1);
 await bridge.sync();assert.equal(app.store.order(orderId).status,'approved');
 await app.bot.process(msg('/start',{},other));await app.bot.process(msg('/new',{},other));assert.equal(app.store.orders(other).length,1,'a new contact can start immediately without Studio approval');
 await bridge.pull();assert.equal((await rows('SELECT access FROM telegram_customers WHERE user_id=?',[other]))[0].access,'allowed');
 // Real 1080p MP4, with fixture producer completion (no AI/render workflow is invoked).
 await mkdir(path.dirname(output),{recursive:true});
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=0x123456:s=1080x1920:r=30:d=0.5','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-shortest','-c:v',...(process.platform==='win32'?['h264_mf','-hw_encoding','0','-pix_fmt','nv12']:['libx264','-pix_fmt','yuv420p']),'-c:a','aac','-movflags','+faststart',output],{windowsHide:true});
 const original=await readFile(output),hash=createHash('sha256').update(original).digest('hex');
 const timeline={format:'video',channel:'Facebook',template:'auto',width:1080,height:1920,fps:30,color:'#123456',tracks:{visual:[{id:'cloud-scene',scene:'intro',label:'Fixture',start:0,duration:15,offset:0,background:'#123456'}],text:[],voice:[],music:[]}};
 await writeFile(output+'.json',JSON.stringify({quality:'final',frames:15,hash}));
 await db.query('UPDATE drafts SET output=?,export_path=? WHERE id=?',[JSON.stringify({id:1,number:1,caption:'Coffee caption',approved:0,timeline}),output,d.id]);await db.query("UPDATE jobs SET status='done' WHERE draft_id=?",[d.id]);
 await sendTelegramVideo(orderId,1,client);await sendTelegramVideo(orderId,1,client);assert.equal(fake.videos.length,1);assert.deepEqual(fake.videos[0],original);
 assert.equal(app.store.order(orderId).archive.hash,hash,'MP4 is available offline immediately after delivery, before the PC syncs status');
 await bridge.sync();assert.equal(app.store.order(orderId).archive.hash,hash);
 app.store.db.prepare("UPDATE outbox SET status='sent' WHERE status='pending'").run();
 await app.bot.process(cb('download:'+orderId+':1'));await app.bot.flush();assert.deepEqual(fake.documents[0],original,'offline raw download preserves every MP4 byte');
 await app.bot.process(cb('approve:'+orderId+':1',other));await bridge.pull();assert.equal((await telegramOrder(orderId)).customer_approved_revision,null);
 const approval=cb('approve:'+orderId+':1');await app.bot.process(approval);await app.bot.process(approval);assert.equal((await telegramOrder(orderId)).customer_approved_revision,null,'approval stays queued while PC is offline');
 await bridge.pull();assert.equal((await telegramOrder(orderId)).customer_approved_revision,1);assert.equal((await detail(d.id)).output?.approved,true);
 await bridge.sync();assert.equal(app.store.order(orderId).editable,true,'approved revisions retain the editable project');
 await app.bot.process(cb('revise:'+orderId+':1'));const revision=msg('Đổi màu nền thành xanh đậm, giữ nội dung.');await app.bot.process(revision);await app.bot.process(revision);
 assert.equal(await count('telegram_edits'),0);const editEvents=app.store.events();await bridge.pull();for(const event of editEvents)await bridge.ingest(event);
 assert.equal(await count('telegram_edits'),1);const editing=await detail(d.id);assert.equal(editing.status,'queued');assert.equal(editing.state.request?.instruction,revision.message.text);assert.deepEqual(editing.state.request?.timeline,timeline);
 await bridge.sync();await app.bot.process(cb('approve:'+orderId+':1'));await bridge.pull();assert.equal((await telegramOrder(orderId)).customer_approved_revision,null,'PC rejects stale acceptance during an edit');
 await db.query('UPDATE drafts SET output=? WHERE id=?',[JSON.stringify({id:2,number:2,caption:'Revised coffee',approved:0,timeline}),d.id]);await db.query("UPDATE jobs SET status='done',state=? WHERE draft_id=?",[JSON.stringify({run:editing.state.run}),d.id]);
 await maintainTelegramCare(client);await maintainTelegramCare(client);assert.equal(fake.videos.length,2);assert.equal((await telegramOrder(orderId)).delivery_revision,2);await bridge.sync();
 await app.bot.process(cb('support:'+orderId+':2'));await app.bot.process(msg('Cần thêm phiên bản cho Threads.'));await bridge.pull();assert.equal((await telegramOrder(orderId)).support_request?.message,'Cần thêm phiên bản cho Threads.');assert.equal(await count('telegram_edits'),1);
 // HTTP command replay is idempotent, including ambiguous results.
 const command={id:crypto.randomUUID(),method:'sendMessage',body:{chat_id:user,text:'idempotence fixture'}};const before=fake.messages.length;
 await client.request('/command',command);await client.request('/command',command);assert.equal(fake.messages.length,before+1);
 const uploaded=await client.upload(output),uncertain={id:crypto.randomUUID(),method:'sendVideo',file:uploaded,body:{chat_id:user,caption:'ambiguous fixture'}};fake.ambiguous=true;
 await assert.rejects(client.request('/command',uncertain),(e:any)=>e.ambiguous);const sent=fake.videos.length;await assert.rejects(client.request('/command',uncertain),(e:any)=>e.ambiguous);assert.equal(fake.videos.length,sent);
 // Do not overwrite a cloud submit made after the PC read its event batch.
 await app.bot.process(msg('/new'));const race=app.store.orders(user)[0];await app.bot.process(cb('platform:'+race.id+':TikTok'));await app.bot.process(msg('Race fixture'));await app.bot.process(cb('submit:'+race.id));
 const snap=await bridge.snapshot();snap.orders.push({...race,status:'draft',draft_id:null,delivery_state:'idle',delivery_revision:null,customer_approved_revision:null,revision:null,job_status:null,progress:null,editable:false});
 app.bot.sync(snap,0);assert.equal(app.store.order(race.id).status,'pending');
 console.log('PASS cloud Telegram: real SQLite restart + isolated MySQL, offline platform/brief/assets/submit, exact-once sync and approval gating, existing edit queue, customer acceptance/support, exact 1080p MP4 upload/download, automatic revised delivery and ambiguous-send protection. Telegram and producer completion are fixtures; no live customer messages or AI generation.');
}finally{
 await app.close();
 if(created.includes('telegram_deliveries'))for(const a of await rows('SELECT file FROM telegram_deliveries'))await rm(a.file,{force:true});
 for(const table of created.reverse())await actualDB.query('DROP TABLE '+prefix+table);
 for(const file of [...files,output,output+'.json'])await rm(file,{force:true});
 if(!path.resolve(root).startsWith(path.resolve(os.tmpdir())+path.sep))throw Error('Unsafe test cleanup');await rm(root,{recursive:true,force:true});await actualDB.end();
}
