import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

export async function docker(args:string[]){
 return new Promise<string>((resolve,reject)=>{
  const child=spawn('docker',args,{windowsHide:true});let output='';
  child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
  child.once('error',reject);child.once('close',code=>code===0?resolve(output.trim()):reject(Error('docker '+args[0]+' failed: '+output.slice(-4000))));
 });
}
export async function eventually<T>(label:string,read:()=>Promise<T|undefined|false>,timeout=120000):Promise<T>{
 const deadline=Date.now()+timeout;
 while(Date.now()<deadline){const result=await read();if(result!==false&&result!==undefined)return result;await new Promise(r=>setTimeout(r,500));}
 throw Error('Timed out: '+label);
}
// A normal n8n server with its own SQLite store, scheduler, error hooks and logs.
// Kill/restart this container only; production n8n and its volume are untouched.
export async function n8nServer(workflows:any[],backendPort:number){
 const name='studio-n8n-check-'+crypto.randomUUID(),root=await mkdtemp(path.join(os.tmpdir(),'studio-n8n-server-'));
 let created=false;
 const cleanup=async()=>{
  if(created)await docker(['rm','-f','-v',name]);
  assert.equal(path.dirname(root),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith('studio-n8n-server-'));
  await rm(root,{recursive:true,force:true});
 };
 try{
  const image=await docker(['inspect','--format','{{.Image}}','marketing-n8n']);
  await docker(['run','-d','--name',name,'-p','127.0.0.1::5678','--add-host','host.docker.internal:host-gateway',
   '-e','N8N_STUDIO_TOKEN='+process.env.N8N_STUDIO_TOKEN,'-e','N8N_DIAGNOSTICS_ENABLED=false','-e','N8N_VERSION_NOTIFICATIONS_ENABLED=false','-e','N8N_TEMPLATES_ENABLED=false','-e','N8N_LOG_LEVEL=warn','-e','N8N_SECURE_COOKIE=false','-e','N8N_BLOCK_ENV_ACCESS_IN_NODE=false',image]);created=true;
  let url='';
  const address=async()=>{const mapping=await docker(['port',name,'5678']);url='http://127.0.0.1:'+Number(mapping.match(/:(\d+)$/)![1]);};
  await address();
  const ready=()=>eventually('isolated n8n readiness',async()=>{try{return (await fetch(url+'/healthz/readiness',{signal:AbortSignal.timeout(2000)})).ok;}catch{return false;}},90000);
  await ready();
  for(const original of workflows){
   const graph=structuredClone(original);
   for(const node of graph.nodes)if(node.type==='n8n-nodes-base.httpRequest')node.parameters.url=node.parameters.url.replaceAll('host.docker.internal:4000','host.docker.internal:'+backendPort);
   const file=path.join(root,graph.id+'.json');await writeFile(file,JSON.stringify(graph));
   await docker(['cp',file,name+':/tmp/'+graph.id+'.json']);
   await docker(['exec',name,'n8n','import:workflow','--input=/tmp/'+graph.id+'.json']);
   await docker(['exec',name,'n8n','publish:workflow','--id='+graph.id]);
  }
  await docker(['restart',name]);await address();await ready();
  console.log('READY isolated n8n server: production schedule, graph and error workflow enabled');
  return {name,get url(){return url;},ready,cleanup,logs:()=>docker(['logs','--tail','120',name]),kill:()=>docker(['kill','--signal','KILL',name]),restart:async()=>{await docker(['start',name]);await address();await ready();}};
 }catch(error){if(created)console.log((await docker(['logs','--tail','50',name])).slice(-4000));await cleanup();throw error;}
}
