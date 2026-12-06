import {mkdtemp,writeFile,readFile,readdir,lstat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
const application=path.resolve(fileURLToPath(new URL('../../',import.meta.url))),active=new Set<string>();
const marker='.studio-owner.json',producer='mt-studio-agent-v1';
export async function createAgentWorkspace(root=os.tmpdir()){
 const cwd=await mkdtemp(path.join(root,'moc-agent-'));
 try{await writeFile(path.join(cwd,marker),JSON.stringify({producer,application,pid:process.pid,started:Date.now()}),{flag:'wx',mode:0o600});active.add(cwd);return cwd;}
 catch(error){await rm(cwd,{recursive:true,force:true});throw error;}
}
export async function finishAgentWorkspace(cwd:string,root=os.tmpdir()){
 if(path.dirname(path.resolve(cwd))!==path.resolve(root)||!/^moc-agent-[a-z0-9]{6}$/i.test(path.basename(cwd)))throw Error('Invalid agent workspace path');
 try{
  const owner=JSON.parse(await readFile(path.join(cwd,marker),'utf8'));if(owner.producer!==producer||owner.application!==application||owner.pid!==process.pid)throw Error('Unexpected agent workspace owner');
  await writeFile(path.join(cwd,marker),JSON.stringify({...owner,finished:Date.now()}));
  await rm(cwd,{recursive:true,force:true,maxRetries:8,retryDelay:250});
 }catch(error){console.warn('Chưa dọn được workspace agent; giữ dấu chủ sở hữu để quét bù:',cwd,(error as NodeJS.ErrnoException).code||'cleanup');}
 finally{active.delete(cwd);}
}
export async function cleanAgentWorkspaces(root=os.tmpdir()){
 let removed=0;
 for(const entry of await readdir(root,{withFileTypes:true})){
  if(!entry.isDirectory()||!/^moc-agent-[a-z0-9]{6}$/i.test(entry.name))continue;
  const cwd=path.resolve(root,entry.name);if(path.dirname(cwd)!==path.resolve(root)||active.has(cwd))continue;
  const info=await lstat(cwd);if(info.isSymbolicLink())continue;
  let owner;try{owner=JSON.parse(await readFile(path.join(cwd,marker),'utf8'));}catch{continue;}
  const stamp=Number(owner.finished||owner.started);
  if(owner.producer!==producer||owner.application!==application||!Number.isInteger(owner.pid)||owner.pid<1||!Number.isFinite(stamp)||stamp<1||Date.now()-stamp<3600000)continue;
  if(owner.pid!==process.pid){try{process.kill(owner.pid,0);continue;}catch(error){if((error as NodeJS.ErrnoException).code!=='ESRCH')continue;}}
  else if(!owner.finished)continue;
  try{await rm(cwd,{recursive:true,force:true,maxRetries:2,retryDelay:100});removed++;}catch(error){console.warn('Agent workspace còn bận, sẽ thử ở lượt bảo trì sau:',(error as NodeJS.ErrnoException).code);}
 }
 return removed;
}
