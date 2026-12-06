import assert from 'node:assert/strict';
import ssh2 from 'ssh2';
import {generateKeyPairSync,createHash,createHmac,randomBytes} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {createGateway} from '../../gateway/server';
import {serveRemote,ttyTransport} from '../../gateway/ssh-relay.mjs';
import {TelegramApi} from '../src/services/telegramApi';
import {db} from '../src/config/db';
import {ensureTelegramConnection,stopTelegramConnection,telegramConnectionStatus,trustedSSHKeys} from '../src/services/telegramConnection';
import {loadTelegramCredential} from '../src/services/telegramCredential';
const {Server,utils}=ssh2;
const temp=await mkdtemp(path.join(os.tmpdir(),'mt-connection-')),password='fixture-'+crypto.randomUUID(),key=crypto.randomUUID()+crypto.randomUUID();
const privateKey=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs1',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}}).privateKey;
const parsed=utils.parseKey(privateKey);if(parsed instanceof Error)throw parsed;
const publicKey=parsed.getPublicSSH(),fingerprint=createHash('sha256').update(publicKey).digest('hex');
let boots=0,authenticated=0,ptyRequests=0,failOneUpstream=false;
const ssh=new Server({hostKeys:[privateKey]},client=>{
 client.on('error',()=>{});
 client.on('authentication',ctx=>{if(ctx.method==='password'&&ctx.password===password){authenticated++;ctx.accept();}else ctx.reject();});
 client.on('ready',()=>client.on('session',accept=>{
  const session=accept();let pty=false;
  session.on('pty',accept=>{pty=true;ptyRequests++;accept();});
  session.on('shell',(accept,reject)=>{
   if(!pty){reject();return;}
   const channel=accept();channel.on('error',()=>{});channel.write('root@fixture:~# ');let buffer='',booted=false;
   channel.on('data',(chunk:Buffer)=>{if(booted)return;buffer+=chunk.toString();if(buffer.includes('exec node /root/mt-studio-bot/ssh-relay.mjs --remote\r')){booted=true;boots++;channel.write('\r\n');const wire=ttyTransport(channel,channel);void serveRemote(wire.input,wire.output).catch(()=>{});}});
  });
 }));
});
class FixtureTelegram extends TelegramApi {constructor(){super('fixture');}override async call<T=any>():Promise<T>{return {id:123456789,username:'fixture_bot'} as T;}}
const gateway=await createGateway({root:path.join(temp,'cloud'),key,api:new FixtureTelegram()});
const oldFetch=globalThis.fetch;
try{
 await new Promise<void>(r=>ssh.listen(0,'127.0.0.1',r));
 await new Promise<void>(r=>gateway.server.listen(0,'127.0.0.1',r));
 const gatewayURL='http://127.0.0.1:'+(gateway.server.address() as any).port;
 // The production worker always targets port 4411 on its remote machine. In
 // this isolated SSH fixture route that one upstream to its real test gateway.
 globalThis.fetch=((url:any,options:any)=>{
  if(typeof url==='string'&&url.startsWith('http://127.0.0.1:4411/')){if(failOneUpstream){failOneUpstream=false;return Promise.reject(Error('fixture upstream stopped'));}url=url.replace('http://127.0.0.1:4411',gatewayURL);}
  return oldFetch(url,options);
 }) as typeof fetch;
 const reservation=createServer();await new Promise<void>(r=>reservation.listen(0,'127.0.0.1',r));const localPort=(reservation.address() as any).port;await new Promise<void>(r=>reservation.close(()=>r()));
 const sshPort=(ssh.address() as any).port;
 process.env.TELEGRAM_BRIDGE_URL='http://127.0.0.1:'+localPort;process.env.TELEGRAM_BRIDGE_KEY=key;
 process.env.TELEGRAM_SSH_HOST='127.0.0.1';process.env.TELEGRAM_SSH_PORT=String(sshPort);process.env.TELEGRAM_SSH_USER='root';
 process.env.TELEGRAM_SSH_KNOWN_HOSTS=path.join(temp,'known_hosts');process.env.TELEGRAM_CREDENTIAL_FILE=path.join(temp,'credential.dpapi');
 const salt=randomBytes(20),hashed='|1|'+salt.toString('base64')+'|'+createHmac('sha1',salt).update('[127.0.0.1]:'+sshPort).digest('base64');
 await writeFile(process.env.TELEGRAM_SSH_KNOWN_HOSTS,hashed+' ssh-rsa '+publicKey.toString('base64')+'\n');
 assert.ok((await trustedSSHKeys('127.0.0.1',sshPort)).has(fingerprint),'hashed OpenSSH known_hosts is checked');
 await assert.rejects(ensureTelegramConnection({password:'wrong-fixture',remember:true}));assert.equal(boots,0);assert.equal(await loadTelegramCredential(),null,'failed authentication never saves credentials');
 await Promise.all([ensureTelegramConnection({password,remember:true}),ensureTelegramConnection({password,remember:true})]);
 assert.equal(boots,1,'simultaneous button/worker calls share one SSH session');assert.equal(ptyRequests,1);assert.equal(await loadTelegramCredential(),password);
 const cipher=await readFile(process.env.TELEGRAM_CREDENTIAL_FILE,'utf8');assert.ok(!cipher.includes(password)&&!cipher.includes('target'),'real Windows DPAPI persists ciphertext');
 const status=await telegramConnectionStatus();assert.equal(status.state,'connected');assert.equal(status.managed,true);assert.equal(status.hasCredential,true);assert.ok(!JSON.stringify(status).includes(password));
 const health=await oldFetch(process.env.TELEGRAM_BRIDGE_URL+'/health',{headers:{Authorization:'Bearer '+key}}).then(r=>r.json());assert.equal(health.username,'fixture_bot');
 stopTelegramConnection();assert.equal((await telegramConnectionStatus()).state,'disconnected');
 await ensureTelegramConnection();assert.equal(boots,2,'after restart/reconnect the encrypted saved password suffices');
 failOneUpstream=true;assert.equal((await oldFetch(process.env.TELEGRAM_BRIDGE_URL+'/health',{headers:{Authorization:'Bearer '+key}})).status,502);await ensureTelegramConnection();assert.equal(boots,2,'a transient upstream failure or queued health probe must not tear down an authenticated SSH transfer');
 assert.equal((await oldFetch(process.env.TELEGRAM_BRIDGE_URL+'/health',{headers:{Authorization:'Bearer '+key}})).status,200);
 await assert.rejects(ensureTelegramConnection({password:'bad-new-password',remember:true}));assert.equal(await loadTelegramCredential(),password,'a rejected password change preserves the valid saved credential');
 assert.ok(authenticated>=2);
 console.log('PASS managed Telegram connection: real SSH2 auth/PTY/protocol and gateway HTTP, trusted hashed host key, concurrent-connect coalescing, Windows DPAPI round-trip, invalid-password protection and reconnect without entering a password. Isolated server; no live Telegram messages or production jobs.');
}finally{
 stopTelegramConnection();globalThis.fetch=oldFetch;await gateway.close();await new Promise<void>(r=>ssh.close(()=>r()));await db.end();
 if(path.dirname(temp)!==path.resolve(os.tmpdir()))throw Error('Unsafe test cleanup');await rm(temp,{recursive:true,force:true});
}
