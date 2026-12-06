import ssh2 from 'ssh2';
import {build} from 'esbuild';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';import path from 'node:path';
import {db} from '../src/config/db';
import {loadTelegramCredential} from '../src/services/telegramCredential';
import {trustedSSHKeys} from '../src/services/telegramConnection';
import {RemoteTelegramApi} from '../src/services/telegramRemote';

const root=await mkdtemp(path.join(os.tmpdir(),'studio-gateway-upgrade-')),client=new ssh2.Client();let channel:ssh2.ClientChannel|undefined;
let buffer='',waiting:((value:any)=>void)|undefined,rejected:((error:Error)=>void)|undefined;
const marker='__MT_STUDIO_MAINTENANCE__';
async function remote(source:string){
 if(source.length>2500)throw Error('Maintenance command exceeds PTY line budget');
 const program=`(async()=>{try{const result=await(async()=>{${source}})();console.log('${marker}'+Buffer.from(JSON.stringify({ok:true,result})).toString('base64'));}catch(error){console.log('${marker}'+Buffer.from(JSON.stringify({ok:false,error:error.message})).toString('base64'));}})();`;
 const encoded=Buffer.from(program).toString('base64');
 return new Promise<any>((resolve,reject)=>{
  buffer='';const timer=setTimeout(()=>{waiting=undefined;rejected=undefined;reject(Error('VPS maintenance timed out'));},60000);
  waiting=value=>{clearTimeout(timer);waiting=undefined;rejected=undefined;value.ok?resolve(value.result):reject(Error(value.error));};rejected=reject;
  channel!.write(`node -e 'eval(Buffer.from("${encoded}","base64").toString())'\r`);
 });
}
try{
 const password=await loadTelegramCredential();if(!password)throw Error('Chưa có credential VPS đã lưu');
 const host=process.env.TELEGRAM_SSH_HOST||'us4.nodaroo.fun',port=Number(process.env.TELEGRAM_SSH_PORT||26902),username=process.env.TELEGRAM_SSH_USER||'root',trusted=await trustedSSHKeys(host,port);
 await new Promise<void>((resolve,reject)=>{client.once('ready',resolve);client.once('error',reject);client.connect({host,port,username,password,hostHash:'sha256',hostVerifier:hash=>trusted.has(hash),readyTimeout:20000});});
 await new Promise<void>((resolve,reject)=>client.shell({term:'xterm',cols:120,rows:40},(error,ch)=>{
  if(error)return reject(error);channel=ch;let ready=false;ch.stderr.resume();ch.on('error',e=>rejected?.(e));
  ch.on('data',(data:Buffer)=>{buffer+=data.toString();const match=buffer.match(new RegExp(marker+'([A-Za-z0-9+/=]+)'));if(match&&waiting){waiting(JSON.parse(Buffer.from(match[1],'base64').toString()));return;}if(!ready&&/[#$]\s*$/.test(buffer.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,''))){ready=true;buffer='';ch.write('stty -echo\r');resolve();}});
 }));
 const probe=await remote(`const fs=await import('node:fs/promises'),{DatabaseSync}=await import('node:sqlite');const app='/root/mt-studio-bot';await fs.stat(app+'/data/gateway.sqlite');const d=new DatabaseSync(app+'/data/gateway.sqlite',{readOnly:true});const busy=Number(d.prepare("SELECT COUNT(*) n FROM commands WHERE status='sending'").get().n)+Number(d.prepare("SELECT COUNT(*) n FROM outbox WHERE status='sending'").get().n);d.close();const disk=await fs.statfs(app);return {busy,freeBytes:disk.bavail*disk.bsize};`);
 console.log('VPS probe:',probe);if(probe.busy||probe.freeBytes<1024**3)throw Error('VPS bận hoặc không đủ 1 GiB trống; chưa thay mã');
 const file=path.join(root,'gateway.mjs');await build({entryPoints:[path.resolve('../gateway/main.ts')],outfile:file,bundle:true,platform:'node',format:'esm',target:'node24',nodePaths:[path.resolve('node_modules')],sourcemap:false,legalComments:'eof'});
 const relay=path.resolve('../gateway/ssh-relay.mjs'),api=new RemoteTelegramApi(process.env.TELEGRAM_BRIDGE_URL!,process.env.TELEGRAM_BRIDGE_KEY!);
 const gatewayHash=await api.upload(file),relayHash=await api.upload(relay);
 const stamp=Date.now();
 const prepared=await remote(`const fs=await import('node:fs/promises'),{DatabaseSync}=await import('node:sqlite'),{createHash}=await import('node:crypto'),{execFileSync}=await import('node:child_process');const app='/root/mt-studio-bot',backup=app+'/rollback-${stamp}';const d=new DatabaseSync(app+'/data/gateway.sqlite');d.exec('PRAGMA busy_timeout=5000');if(d.prepare("SELECT COUNT(*) n FROM commands WHERE status='sending'").get().n||d.prepare("SELECT COUNT(*) n FROM outbox WHERE status='sending'").get().n)throw Error('Gateway đang gửi; chưa thay mã');await fs.mkdir(backup,{mode:448});d.exec("VACUUM INTO '"+backup+"/gateway.sqlite'");for(const [name,hash]of [['gateway.mjs','${gatewayHash}'],['ssh-relay.mjs','${relayHash}']]){const row=d.prepare('SELECT file FROM files WHERE hash=?').get(hash);if(!row)throw Error('Missing staged file');const bytes=await fs.readFile(row.file);if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Staged file hash mismatch');await fs.copyFile(app+'/'+name,backup+'/'+name);await fs.writeFile(app+'/'+name+'.next.mjs',bytes,{mode:384});execFileSync(process.execPath,['--check',app+'/'+name+'.next.mjs'],{stdio:'pipe'});}d.close();return {rollback:backup,syntaxChecked:true};`);
 console.log('Prepared rollback and syntax checked:',prepared);
 const install=await remote(`const fs=await import('node:fs/promises'),app='/root/mt-studio-bot',backup=app+'/rollback-${stamp}',pids=[];for(const pid of await fs.readdir('/proc'))if(/^\\d+$/.test(pid))try{const args=(await fs.readFile('/proc/'+pid+'/cmdline')).toString().split('\\0');if(args.includes('gateway.mjs')&&await fs.readlink('/proc/'+pid+'/cwd')===app)pids.push(Number(pid));}catch{}if(pids.length!==1)throw Error('Không xác định duy nhất gateway worker');try{for(const name of ['gateway.mjs','ssh-relay.mjs'])await fs.rename(app+'/'+name+'.next.mjs',app+'/'+name);process.kill(pids[0],'SIGTERM');}catch(error){for(const name of ['gateway.mjs','ssh-relay.mjs'])await fs.copyFile(backup+'/'+name,app+'/'+name);throw error;}return {rollback:backup,restartedWorker:pids[0]};`);
 console.log('Installed gateway and relay:',install);
 // Read the remote loopback service directly; the old live relay only knows
 // the old route allowlist until the local API reconnects it.
 const healthy=await remote(`const fs=await import('node:fs/promises'),source=await fs.readFile('/root/mt-studio-bot/.env','utf8');const line=source.match(/^TELEGRAM_BRIDGE_KEY=(.+)$/m)[1],key=line.startsWith('"')?JSON.parse(line):line;for(let n=0;n<30;n++){try{const r=await fetch('http://127.0.0.1:4411/health',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(2000)}),value=await r.json();if(r.ok&&value.backupVersion===1)return {healthy:true,backupVersion:1};}catch{}await new Promise(r=>setTimeout(r,1000));}throw Error('Gateway mới chưa healthy; giữ thư mục rollback để phục hồi');`);
 console.log('Verified remote gateway:',healthy);
 const cleaned=await remote(`const fs=await import('node:fs/promises'),{DatabaseSync}=await import('node:sqlite'),{createHash}=await import('node:crypto'),app='/root/mt-studio-bot';const d=new DatabaseSync(app+'/data/gateway.sqlite');let removed=0;for(const [name,hash] of [['gateway.mjs','${gatewayHash}'],['ssh-relay.mjs','${relayHash}']]){const file=app+'/'+name+'.next';try{if(createHash('sha256').update(await fs.readFile(file)).digest('hex')===hash)await fs.unlink(file);}catch(error){if(error.code!=='ENOENT')throw error;}}for(const hash of ['${gatewayHash}','${relayHash}']){const row=d.prepare('SELECT file FROM files WHERE hash=?').get(hash);if(!row)continue;if(!row.file.startsWith(app+'/data/')||!row.file.endsWith('/'+hash))throw Error('Unexpected staging path');if(createHash('sha256').update(await fs.readFile(row.file)).digest('hex')!==hash)throw Error('Staging hash changed');if(d.prepare('SELECT COUNT(*) n FROM orders WHERE data LIKE ?').get('%'+hash+'%').n)continue;await fs.unlink(row.file);d.prepare('DELETE FROM files WHERE hash=?').run(hash);removed++;}d.close();return {stagedFilesRemoved:removed};`);
 console.log(cleaned);
}finally{channel?.end();client.end();await db.end();if(path.dirname(root)!==os.tmpdir())throw Error('Unsafe gateway temp path');await rm(root,{recursive:true,force:true});}
