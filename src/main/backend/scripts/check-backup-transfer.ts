import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';import path from 'node:path';
import {createGateway} from '../../gateway/server';
import {TelegramApi} from '../src/services/telegramApi';
import {mirrorBackupToVps,downloadBackupFromVps,backupTransferProgress} from '../src/services/remoteBackup';
import {verifyBackup} from '../src/services/backup';
import {db} from '../src/config/db';
const root=await mkdtemp(path.join(os.tmpdir(),'studio-backup-proof-')),previousUrl=process.env.TELEGRAM_BRIDGE_URL,previousKey=process.env.TELEGRAM_BRIDGE_KEY;
const originalFetch=globalThis.fetch;let retryInjected=false,uploadReady=false;
let apiCalls=0;class FixtureApi extends TelegramApi{override async call<T=any>(method:string):Promise<T>{apiCalls++;assert.equal(method,'getMe');return {id:123456,username:'fixture'} as T;}}
const secret='fixture-backup-key-'.padEnd(64,'x'),id='backup-'+Date.now()+'-01234567',directory=path.join(root,id);let gateway:Awaited<ReturnType<typeof createGateway>>|undefined;
async function start(){gateway=await createGateway({root:path.join(root,'gateway'),key:secret,api:new FixtureApi('fixture')});await new Promise<void>(r=>gateway!.server.listen(0,'127.0.0.1',r));process.env.TELEGRAM_BRIDGE_URL='http://127.0.0.1:'+(gateway.server.address() as any).port;process.env.TELEGRAM_BRIDGE_KEY=secret;}
try{
 await mkdir(path.join(directory,'storage','uploads'),{recursive:true});
 const content=Buffer.from('customer-private-fixture'),database=Buffer.from(JSON.stringify({drafts:{ddl:'fixture',data:[]}}));await writeFile(path.join(directory,'storage','uploads','original.txt'),content);await writeFile(path.join(directory,'database.json'),database);
 const manifest={version:1,tables:['drafts'],files:{'database.json':createHash('sha256').update(database).digest('hex'),'storage/uploads/original.txt':createHash('sha256').update(content).digest('hex')}};await writeFile(path.join(directory,'manifest.json'),JSON.stringify(manifest));
 await start();await mirrorBackupToVps(directory,()=>{uploadReady=true;assert.equal(backupTransferProgress?.phase,'uploading');assert.ok(backupTransferProgress!.totalBytes>0);});
 assert.equal(uploadReady,true);assert.equal(backupTransferProgress?.phase,'verified');assert.equal(backupTransferProgress?.sentBytes,backupTransferProgress?.totalBytes);
 await gateway!.close();gateway=undefined;await start();
 globalThis.fetch=async(...args)=>{if(!retryInjected&&String(args[0]).includes('/backup-chunks/')&&(args[1]?.method||'GET')==='GET'){retryInjected=true;throw TypeError('fetch failed');}return originalFetch(...args);};
 const destination=path.join(root,'download');await downloadBackupFromVps(id,destination);assert.equal(retryInjected,true);assert.deepEqual(await verifyBackup(destination),{files:2,tables:1,missing:[]});assert.deepEqual(await readFile(path.join(destination,'storage','uploads','original.txt')),content);
 const envelopeFile=path.join(root,'gateway','backups',id+'.json'),envelope=JSON.parse(await readFile(envelopeFile,'utf8'));await writeFile(envelopeFile,JSON.stringify({...envelope,tag:'0'.repeat(32)}));await assert.rejects(downloadBackupFromVps(id,path.join(root,'bad-tag')));await writeFile(envelopeFile,JSON.stringify(envelope));
 process.env.TELEGRAM_BRIDGE_KEY='wrong-decryption-key-'.padEnd(64,'y');
 await assert.rejects(downloadBackupFromVps(id,path.join(root,'wrong-key')));process.env.TELEGRAM_BRIDGE_KEY=secret;
 assert.equal(apiCalls,2,'no Telegram send or polling during backup');
 console.log('PASS encrypted backup transfer through real HTTP gateway, SHA-256 chunks, durable restart, authenticated retrieval/decryption, full file verification, and wrong-key rejection. Gateway is isolated; no real VPS or Telegram messages.');
}finally{globalThis.fetch=originalFetch;if(gateway)await gateway.close();previousUrl===undefined?delete process.env.TELEGRAM_BRIDGE_URL:process.env.TELEGRAM_BRIDGE_URL=previousUrl;previousKey===undefined?delete process.env.TELEGRAM_BRIDGE_KEY:process.env.TELEGRAM_BRIDGE_KEY=previousKey;await db.end();assert.equal(path.dirname(root),os.tmpdir());await rm(root,{recursive:true,force:true});}
