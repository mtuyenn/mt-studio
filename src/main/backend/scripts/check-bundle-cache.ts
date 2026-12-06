import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir,readdir,rm,access} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {cachedBundle} from '../src/services/bundleCache';

const temp=await mkdtemp(path.join(os.tmpdir(),'studio-bundle-cache-check-'));
const root=path.join(temp,'cache'),log=path.join(temp,'builds');
const key=(n:number)=>n.toString(16).padStart(64,'0');
const module=pathToFileURL(path.resolve('src/services/bundleCache.ts')).href;
function worker(n:number,hold=false){
 const script=`import {cachedBundle} from ${JSON.stringify(module)};import {appendFile,writeFile} from 'node:fs/promises';
 await cachedBundle(${JSON.stringify(root)},${JSON.stringify(key(n))},async dir=>{await appendFile(${JSON.stringify(log)},'build\\n');await new Promise(r=>setTimeout(r,150));await writeFile(dir+'/index.html','ready');});console.log('READY');${hold?'process.stdin.resume();':''}`;
 const child=spawn(process.execPath,['--import','tsx','--input-type=module','-e',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});
 let output='';const done=new Promise<void>((resolve,reject)=>{child.once('error',reject);child.stderr.on('data',b=>output+=b);child.once('exit',code=>code===0?resolve():reject(Error(output+' exit '+code)));});
 const ready=new Promise<void>((resolve,reject)=>{child.stdout.on('data',b=>{if(String(b).includes('READY'))resolve();});done.then(resolve,reject);});
 return {child,ready,done};
}
let holder:ReturnType<typeof worker>|undefined;
try{
 const a=worker(1),b=worker(1);await Promise.all([a.done,b.done]);
 await worker(1).done;
 assert.equal((await readFile(log,'utf8')).trim().split('\n').length,1,'parallel callers and later processes reuse one completed build');
 holder=worker(1,true);await holder.ready;
 for(const n of [2,3,4])await worker(n).done;
 await access(path.join(root,key(1),'index.html'));
 assert.equal((await readdir(root)).filter(n=>/^[a-f0-9]{64}$/.test(n)).length,3,'live lease plus current and one idle bundle');
 holder.child.stdin.end();await holder.done;holder=undefined;
 await worker(5).done;
 assert.equal((await readdir(root)).filter(n=>/^[a-f0-9]{64}$/.test(n)).length,2,'dead process leases do not accumulate bundles');
 await assert.rejects(cachedBundle(root,key(6),async dir=>{await writeFile(path.join(dir,'partial'),'incomplete');throw Error('interrupted build');}),/interrupted build/);
 await assert.rejects(access(path.join(root,key(6))));
 await worker(6).done;
 // Recover the lock left by a terminated builder without reusing incomplete output.
 await mkdir(path.join(root,'.lock'));await writeFile(path.join(root,'.lock','pid'),'2147483646');await worker(6).done;
 const foreign=path.join(temp,'foreign');await mkdir(foreign);await writeFile(path.join(foreign,'video.mp4'),'keep');
 await assert.rejects(cachedBundle(foreign,key(7),async()=>{}),/not owned/);
 assert.equal(await readFile(path.join(foreign,'video.mp4'),'utf8'),'keep');
 console.log('PASS bundle cache: concurrent build, process reuse, live lease, bounded old versions, failed build recovery, foreign data preserved');
}finally{if(holder){holder.child.stdin.end();await holder.done;}await rm(temp,{recursive:true,force:true});}
