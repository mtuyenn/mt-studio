import {createHash,randomBytes} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readdir,readFile,writeFile,copyFile,rename,lstat,rm,statfs} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {protectPrivateFile} from './privateFiles';
import {mirrorBackupToVps,backupTransferProgress} from './remoteBackup';
import {hasActiveWork} from './activity';
import {exportStorageIdle} from './exportStorage';
import {db,storage,Problem} from '../config/db';

const backupRoot=()=>path.resolve(process.env.STUDIO_BACKUP_DIR||path.join(process.env.LOCALAPPDATA||os.homedir(),'MTStudio','backups'));
export let backupRunning=false;
let mirroring=false;
let lastError:string|null=null;
async function fileHash(file:string){const hash=createHash('sha256');for await(const part of createReadStream(file))hash.update(part);return hash.digest('hex');}
async function mirrorVps(directory:string){
 if(mirroring)return;
 mirroring=true;lastError=null;try{return await mirrorBackupToVps(directory,()=>{backupRunning=false;});}catch(error){lastError=(error as Error).message;throw error;}finally{mirroring=false;}
}
async function prune(root:string){
 const keep=Number(process.env.STUDIO_BACKUP_KEEP||7);if(!Number.isInteger(keep)||keep<2||keep>90)throw Error('STUDIO_BACKUP_KEEP phải từ 2 đến 90');
 const names=(await readdir(root)).filter(n=>/^backup-\d{13}-[a-f0-9]{8}$/.test(n)).sort();
 for(const name of names.slice(0,-keep)){
  const candidate=path.resolve(root,name);if(path.dirname(candidate)!==path.resolve(root))throw Error('Unsafe backup retention path');
  const manifest=JSON.parse(await readFile(path.join(candidate,'manifest.json'),'utf8'));if(manifest.owner!=='marketing-studio')continue;
  await verifyBackup(candidate);await rm(candidate,{recursive:true,force:true});
 }
}
export async function backupStatus(){
 const root=backupRoot();const names=await readdir(root).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return [] as string[];});
 const latest=names.filter(n=>/^backup-\d{13}-[a-f0-9]{8}$/.test(n)).sort().at(-1);
 const mirrored=latest?await readFile(path.join(root,latest,'mirrored.json'),'utf8').then(JSON.parse).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return null;}):null;
 return {root,latest:latest||null,manifest:latest?JSON.parse(await readFile(path.join(root,latest,'manifest.json'),'utf8')):null,running:backupRunning||mirroring,lastError,progress:backupTransferProgress,independentVerified:!!mirrored,independentDestination:process.env.STUDIO_BACKUP_REMOTE==='telegram-vps'?'telegram-vps':process.env.STUDIO_BACKUP_MIRROR_DIR||null};
}
export async function verifyBackup(root:string){
 const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
 if(manifest.version!==1||!manifest.files||!Array.isArray(manifest.tables))throw Error('Backup manifest không hợp lệ');
 for(const [relative,hash] of Object.entries(manifest.files)){
  const file=path.resolve(root,relative);if(!file.startsWith(path.resolve(root)+path.sep))throw Error('Đường dẫn backup không hợp lệ');
  if(await fileHash(file)!==hash)throw Error('Backup sai hash: '+relative);
 }
 const database=JSON.parse(await readFile(path.join(root,'database.json'),'utf8'));
 if(manifest.tables.some((name:string)=>!database[name]))throw Error('Backup thiếu bảng dữ liệu');
 return {files:Object.keys(manifest.files).length,tables:manifest.tables.length,missing:manifest.missing||[]};
}
export async function createBackup(){
 if(backupRunning||mirroring)throw new Problem(409,'Đang sao lưu');
 backupRunning=true;
 lastError=null;
 const root=backupRoot(),name='backup-'+Date.now()+'-'+randomBytes(4).toString('hex'),temporary=path.join(root,'.'+name),destination=path.join(root,name);
 if(root===path.resolve(storage)||root.startsWith(path.resolve(storage)+path.sep)){backupRunning=false;throw Error('Backup phải nằm ngoài storage');}
 let cx:Awaited<ReturnType<typeof db.getConnection>>|undefined,migrationLocked=false;
 try{
  const [active]=await db.query<any[]>("SELECT draft_id FROM jobs WHERE status='running' UNION SELECT id FROM telegram_orders WHERE delivery_state='sending' UNION SELECT id FROM publication_attempts WHERE status IN ('preparing','sending') LIMIT 1");if(active.length||hasActiveWork()||!exportStorageIdle())throw new Problem(409,'Chờ dựng/giao/đăng đang chạy kết thúc trước khi sao lưu');
  await mkdir(root,{recursive:true});await protectPrivateFile(root,true);const disk=await statfs(root);if(disk.bavail*disk.bsize<2*1024**3)throw Error('Cần tối thiểu 2 GiB trống để bắt đầu backup');
  await mkdir(temporary,{recursive:true});
  cx=await db.getConnection();const [locked]=await cx.query<any[]>("SELECT GET_LOCK('studio_migrate',30) ok");if(!locked[0].ok)throw Error('Đang nâng cấp schema, chưa thể sao lưu');migrationLocked=true;await cx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');await cx.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
  const [records]=await cx.query<any[]>('SHOW TABLES');const database:Record<string,unknown>={};
  for(const record of records){const table=String(Object.values(record)[0]);if(!/^[a-z][a-z0-9_]*$/.test(table)||/^(audit|n8n|tele|gc|safety|board|prod)_[a-f0-9]{8,16}_/.test(table))continue;
   const [ddl]=await cx.query<any[]>('SHOW CREATE TABLE `'+table+'`');const [data]=await cx.query('SELECT * FROM `'+table+'`');const [columns]=await cx.query('SHOW COLUMNS FROM `'+table+'`');database[table]={ddl:Object.values(ddl[0])[1],columns,data};
  }
  await cx.commit();await cx.query("SELECT RELEASE_LOCK('studio_migrate')");migrationLocked=false;cx.release();cx=undefined;
  const files:Record<string,string>={},missing:string[]=[];let totalBytes=0;
  const reserve=(bytes:number)=>{if(totalBytes+bytes>disk.bavail*disk.bsize-2*1024**3)throw Error('Không đủ dung lượng dự phòng cho backup; chưa đụng dữ liệu dự án');totalBytes+=bytes;};
  const put=async(relative:string,bytes:Buffer)=>{reserve(bytes.length);relative=relative.split(path.sep).join('/');const file=path.join(temporary,relative);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,bytes,{flag:'wx'});files[relative]=createHash('sha256').update(bytes).digest('hex');};
  const putFile=async(relative:string,source:string)=>{reserve((await lstat(source)).size);relative=relative.split(path.sep).join('/');const file=path.join(temporary,relative);await mkdir(path.dirname(file),{recursive:true});await copyFile(source,file);files[relative]=await fileHash(file);};
  await put('database.json',Buffer.from(JSON.stringify(database)));
  // Persist project inputs and workspace history, excluding rebuildable caches,
  // models, credentials and the temporary renderer/agent runtime.
  const folders=['uploads','voice','exports','references','roughcuts','templates','music'];
  async function walk(dir:string,relative:string){
   let entries;try{entries=await readdir(dir,{withFileTypes:true});}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return;throw e;}
   for(const entry of entries){const source=path.join(dir,entry.name),next=path.join(relative,entry.name);
    if(entry.isSymbolicLink()||(await lstat(source)).isSymbolicLink())throw Error('Backup không theo symlink: '+next);
    if(entry.isDirectory()){if(entry.name==='ranges'||/^(work|visual|mux|audio-work)-/.test(entry.name))continue;await walk(source,next);}
    else if(entry.isFile()&&!entry.name.endsWith('.tmp')&&!entry.name.endsWith('.part')){try{await putFile(path.join('storage',next),source);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;missing.push(next);}}
   }
  }
  for(const folder of folders)await walk(path.join(storage,folder),folder);
  const manifest={version:1,owner:'marketing-studio',sourceStorage:path.resolve(storage),created:new Date().toISOString(),tables:Object.keys(database),files,missing,totalBytes};await writeFile(path.join(temporary,'manifest.json'),JSON.stringify(manifest),{flag:'wx'});
  await verifyBackup(temporary);await rename(temporary,destination);
  const mirror=process.env.STUDIO_BACKUP_MIRROR_DIR;
  if(mirror){
   const target=path.resolve(mirror,name);if(target.startsWith(root+path.sep))throw Error('Bản độc lập phải nằm ngoài thư mục backup local');
   await mkdir(target,{recursive:true});for(const relative of [...Object.keys(files),'manifest.json']){await mkdir(path.dirname(path.join(target,relative)),{recursive:true});await copyFile(path.join(destination,relative),path.join(target,relative));}await verifyBackup(target);
   await writeFile(path.join(destination,'mirrored.json'),JSON.stringify({destination:target,verifiedAt:new Date().toISOString()}));
   await prune(path.resolve(mirror));
  }
  if(process.env.STUDIO_BACKUP_REMOTE==='telegram-vps')await mirrorVps(destination);
  await prune(root);
  return {directory:destination,...await verifyBackup(destination),independentCopy:!!mirror||process.env.STUDIO_BACKUP_REMOTE==='telegram-vps'};
 }catch(error){lastError=(error as Error).message;if(cx){await cx.rollback().catch(()=>{});if(migrationLocked)await cx.query("SELECT RELEASE_LOCK('studio_migrate')").catch(()=>{});cx.release();}throw error;}
 finally{if(path.dirname(temporary)!==root)throw Error('Unsafe backup temporary directory');await rm(temporary,{recursive:true,force:true});backupRunning=false;}
}
export function startBackup(){
 if(backupRunning||mirroring)throw new Problem(409,'Đang sao lưu');
 void createBackup().catch(error=>console.error('Backup chưa hoàn tất:',error.message));return {accepted:true};
}
export async function backupIfDue(){
 const status=await backupStatus();
  if(!status.running&&(!status.manifest||Date.now()-Date.parse(status.manifest.created)>24*60*60*1000))await createBackup();
  else if(!status.running&&status.latest&&!status.independentVerified&&process.env.STUDIO_BACKUP_REMOTE==='telegram-vps')await mirrorVps(path.join(status.root,status.latest));
}
// Reserve a quiet job boundary for a due local snapshot even when the queue
// stays nonempty. A failed remote transfer never blocks every subsequent job:
// the newly verified local copy satisfies admission until background retries.
export async function backupBeforeClaim(){
 const status=await backupStatus();
 if(status.running||status.manifest&&Date.now()-Date.parse(status.manifest.created)<24*60*60*1000||hasActiveWork()||!exportStorageIdle())return;
 const [running]=await db.query<any[]>("SELECT draft_id FROM jobs WHERE status='running' UNION SELECT id FROM telegram_orders WHERE delivery_state='sending' UNION SELECT id FROM publication_attempts WHERE status IN ('preparing','sending') LIMIT 1");if(running.length)return;
 startBackup();
}
