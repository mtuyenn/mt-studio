import {createHash,randomUUID} from 'node:crypto';
import {mkdir,writeFile,readFile,rename,readdir,rm,stat,statfs} from 'node:fs/promises';
import path from 'node:path';
import {z} from '../backend/src/services/telegramRemoteSchemas';
const hash=z.string().regex(/^[a-f0-9]{64}$/),id=z.string().regex(/^backup-\d{13}-[a-f0-9]{8}$/);
export const backupEnvelope=z.object({version:z.literal(1),id,created:z.string(),salt:hash,iv:z.string().regex(/^[a-f0-9]{24}$/),tag:z.string().regex(/^[a-f0-9]{32}$/),chunks:z.array(z.object({hash,bytes:z.number().int().min(1).max(10*1024*1024)})).min(1).max(10000)});
export class GatewayBackups {
 readonly root:string;
 constructor(root:string){this.root=path.resolve(root,'backups');}
 async put(hash:string,bytes:Buffer){
  if(!/^[a-f0-9]{64}$/.test(hash)||!bytes.length||bytes.length>10*1024*1024||createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Backup chunk không khớp');
  await mkdir(path.join(this.root,'chunks'),{recursive:true,mode:0o700});
  const space=await statfs(this.root);if(space.bavail*space.bsize<bytes.length+512*1024*1024)throw Error('VPS không đủ dung lượng an toàn cho backup');
  const file=path.join(this.root,'chunks',hash),temporary=file+'.'+randomUUID()+'.tmp';
  try{await writeFile(temporary,bytes,{mode:0o600,flag:'wx'});await rename(temporary,file);}finally{await rm(temporary,{force:true});}
 }
 async chunk(hash:string){
  if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid backup chunk');const bytes=await readFile(path.join(this.root,'chunks',hash));if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Backup chunk hỏng');return bytes;
 }
 async commit(input:unknown){
  const envelope=backupEnvelope.parse(input);await mkdir(this.root,{recursive:true,mode:0o700});
  for(const chunk of envelope.chunks)if((await this.chunk(chunk.hash)).length!==chunk.bytes)throw Error('Backup thiếu chunk');
  const file=path.join(this.root,envelope.id+'.json'),temporary=file+'.'+randomUUID()+'.tmp';
  try{await writeFile(temporary,JSON.stringify(envelope),{mode:0o600,flag:'wx'});await rename(temporary,file);}finally{await rm(temporary,{force:true});}
  // Only this encrypted-backup namespace is collected. Customer media is separate.
  const names=(await readdir(this.root)).filter(n=>/^backup-\d{13}-[a-f0-9]{8}\.json$/.test(n)).sort();
  for(const name of names.slice(0,-7))await rm(path.join(this.root,name));
  const keep=new Set<string>();for(const name of names.slice(-7)){const data=backupEnvelope.parse(JSON.parse(await readFile(path.join(this.root,name),'utf8')));for(const c of data.chunks)keep.add(c.hash);}
  for(const name of await readdir(path.join(this.root,'chunks')))if(/^[a-f0-9]{64}$/.test(name)&&!keep.has(name)&&(await stat(path.join(this.root,'chunks',name))).mtimeMs<Date.now()-86400000)await rm(path.join(this.root,'chunks',name));
  return {id:envelope.id,chunks:envelope.chunks.length,verified:true};
 }
 async list(){return (await readdir(this.root).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return [] as string[];})).filter(n=>/^backup-\d{13}-[a-f0-9]{8}\.json$/.test(n)).sort();}
 async manifest(name:string){id.parse(name);return backupEnvelope.parse(JSON.parse(await readFile(path.join(this.root,name+'.json'),'utf8')));}
}
