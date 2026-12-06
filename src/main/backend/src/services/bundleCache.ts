import {mkdir,readFile,writeFile,readdir,rm,stat,lstat} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const marker='.studio-remotion-cache';
const alive=(pid:number)=>{try{process.kill(pid,0);return true;}catch(e){return (e as NodeJS.ErrnoException).code==='EPERM';}};

// Only this private directory contains disposable webpack output. Never prune storage.
export async function cachedBundle(root:string,key:string,build:(outDir:string)=>Promise<unknown>){
 if(!/^[a-f0-9]{64}$/.test(key))throw Error('Invalid render cache key');
 root=path.resolve(root);await mkdir(root,{recursive:true});
 if((await lstat(root)).isSymbolicLink())throw Error('Render cache cannot be a symlink');
 const names=await readdir(root);
 if(!names.includes(marker)){
  if(names.length)throw Error('Render cache directory is not owned by Studio: '+root);
  await writeFile(path.join(root,marker),'Disposable Remotion bundles, not video outputs.\n');
 }
 const lock=path.join(root,'.lock'),deadline=Date.now()+300000;
 for(;;){
  try{await mkdir(lock);await writeFile(path.join(lock,'pid'),String(process.pid));break;}
  catch(e){
   if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
   const pid=Number(await readFile(path.join(lock,'pid'),'utf8').catch(()=>''));
   // A killed builder leaves a lock; an empty lock gets time to write its owner.
   if(pid&&!alive(pid))await rm(lock,{recursive:true,force:true});
   else if(!pid){const age=await stat(lock).then(s=>Date.now()-s.mtimeMs).catch(()=>0);if(age>30000)await rm(lock,{recursive:true,force:true});}
   if(Date.now()>deadline)throw Error('Timed out waiting for Remotion cache builder');
   await delay(100);
  }
 }
 const dir=path.join(root,key);
 try{
  await mkdir(dir,{recursive:true});
  if((await lstat(dir)).isSymbolicLink())throw Error('Render bundle cannot be a symlink');
  // Keep every bundle used by a living process. Leases also cover HTTP render calls.
  await writeFile(path.join(dir,'.lease-'+process.pid),'');
  const ready=await readFile(path.join(dir,'.ready'),'utf8').catch(()=>null);
  if(ready!==key){
   try{await build(dir);await stat(path.join(dir,'index.html'));await writeFile(path.join(dir,'.ready'),key);}
   catch(e){await rm(dir,{recursive:true,force:true});throw e;}
  }
  const idle:{dir:string;time:number}[]=[];
  for(const name of await readdir(root)){
   if(name===key||!/^[a-f0-9]{64}$/.test(name))continue;
   const candidate=path.join(root,name),info=await lstat(candidate);
   if(!info.isDirectory()||info.isSymbolicLink())continue;
   let used=false;
   for(const file of await readdir(candidate)){
    const lease=/^\.lease-(\d+)$/.exec(file);if(!lease)continue;
    if(alive(Number(lease[1])))used=true;else await rm(path.join(candidate,file),{force:true});
   }
   if(!used)idle.push({dir:candidate,time:info.mtimeMs});
  }
  // Current bundle + one previous idle version; live renderers are always protected.
  idle.sort((a,b)=>b.time-a.time);
  for(const old of idle.slice(1))await rm(old.dir,{recursive:true,force:true});
  return dir;
 }finally{await rm(lock,{recursive:true,force:true});}
}
