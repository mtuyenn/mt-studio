import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createGateway} from '../../gateway/server';
import {TelegramApi} from '../src/services/telegramApi';
import {createLocalRelay,ttyTransport} from '../../gateway/ssh-relay.mjs';
const key=crypto.randomUUID()+crypto.randomUUID(),auth={Authorization:'Bearer '+key};
const temp=await mkdtemp(path.join(os.tmpdir(),'mt-ssh-relay-'));
let seen!:()=>void,release!:()=>void;const requested=new Promise<void>(r=>seen=r),hold=new Promise<void>(r=>release=r);
let sent=0;
class FakeTelegram extends TelegramApi {
 constructor(){super('fixture');}
 override async call<T=any>(method:string):Promise<T>{if(method==='getMe')return {id:123456789,username:'fixture_bot'} as T;if(method==='getWebhookInfo')return {url:''} as T;if(method==='sendMessage'){sent++;seen();await hold;}return {message_id:988} as T;}
}
const gateway=await createGateway({root:temp,key,api:new FakeTelegram()});
let child:any,relay:any;
try{
 await new Promise<void>((resolve,reject)=>{gateway.server.once('error',reject);gateway.server.listen(4411,'127.0.0.1',resolve);});
 // Exercise the installed worker and the TTY-safe wire format. Live SSH/PTY
 // authentication is separate from this local transport regression.
 child=spawn(process.execPath,[path.resolve('../gateway/ssh-relay.mjs'),'--remote'],{stdio:['pipe','pipe','pipe'],windowsHide:true});
 let stderr='';child.stderr.on('data',(b:Buffer)=>stderr+=b.toString());
 let ready!:()=>void;const isReady=new Promise<void>(r=>ready=r);
 relay=createLocalRelay({...ttyTransport(child.stdout,child.stdin),key,onReady:ready});
 child.once('exit',()=>relay.fail());
 await new Promise<void>(r=>relay.server.listen(0,'127.0.0.1',r));
 const timer=setTimeout(()=>{throw Error('Relay handshake failed: '+stderr);},10000);await isReady;clearTimeout(timer);
 const url='http://127.0.0.1:'+relay.server.address().port;
 assert.equal((await fetch(url+'/health')).status,401);
 assert.equal((await fetch(url+'/unknown',{headers:auth})).status,404);
 const health=await fetch(url+'/health',{headers:auth}).then(r=>r.json());assert.equal(health.botId,'123456789');assert.equal(health.activated,false);
 const activation=await fetch(url+'/activate',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({ack:0,snapshot:{botId:'123456789',maxNumber:0,nextUpdate:0,customers:[],orders:[]}})});assert.equal(activation.status,200);
 const original=randomBytes(50*1024*1024),hash=createHash('sha256').update(original).digest('hex');
 const upload=await fetch(url+'/files/'+hash,{method:'PUT',headers:{...auth,'Content-Type':'application/octet-stream'},body:original});assert.equal(upload.status,200);
 const download=Buffer.from(await fetch(url+'/files/'+hash,{headers:auth}).then(r=>r.arrayBuffer()));assert.deepEqual(download,original,'exact 50 MiB transfer without base64 conversion or truncation');
 await Promise.all(Array.from({length:3},async()=>{const response=await fetch(url+'/health',{headers:auth});assert.equal(response.status,200);assert.equal((await response.json()).activated,true);}));
 const sending=fetch(url+'/command',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),method:'sendMessage',body:{chat_id:'123',text:'fixture'}})});
 await requested;child.kill();
 const uncertain=await sending;assert.equal(uncertain.status,503);assert.equal((await uncertain.json()).ambiguous,true);assert.equal(sent,1,'disconnect does not resend an in-flight command');release();
 console.log('PASS SSH PTY wire format: installed worker/Node pipes, authenticated real gateway HTTP, 50 MiB exact upload/download, multiplexed requests, route restriction and ambiguous-send disconnect protection. Live SSH/PTY authentication is separate.');
}finally{
 release();if(child&&child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}
 if(relay){relay.fail();relay.server.closeAllConnections();await new Promise<void>(r=>relay.server.close(()=>r()));}
 await gateway.close();
 if(path.dirname(temp)!==path.resolve(os.tmpdir()))throw Error('Unsafe test cleanup');await rm(temp,{recursive:true,force:true});
}
