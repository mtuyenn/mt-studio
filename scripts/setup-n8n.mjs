import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');
async function env(file,values){let text=await readFile(file,'utf8').catch(()=> '');for(const [key,value] of Object.entries(values)){const pattern=new RegExp('^'+key+'=.*$','m');text=pattern.test(text)?text.replace(pattern,key+'='+value):text+'\n'+key+'='+value;}await writeFile(file,text.trim()+'\n');}
if(!process.argv.includes('--workflow-only')){
 const backend=path.join(root,'src/main/backend/.env');const current=await readFile(backend,'utf8').catch(()=> '');const token=/^N8N_STUDIO_TOKEN=(.+)$/m.exec(current)?.[1]||randomBytes(32).toString('hex');
 const model=/^AGY_MODEL=(.+)$/m.exec(current)?.[1].trim()||'gemini-4-neon-high';
 const timeout=/^AGY_TIMEOUT_SECONDS=(.+)$/m.exec(current)?.[1].trim()||'480';
 await env(backend,{N8N_STUDIO_TOKEN:token,AGY_MODEL:model,AGY_TIMEOUT_SECONDS:timeout});await env(path.join(root,'.env'),{N8N_STUDIO_TOKEN:token});
}
const {buildWorkflows}=await import('./video-workflow.mjs');
for(const [file,workflow] of buildWorkflows()){
 await writeFile(path.join(root,'workflows',file),JSON.stringify(workflow,null,2));
 console.log('Prepared '+file);
}
if(process.argv.includes('--install')){
 // Keep the scheduler stopped until both sides of the workflow contract are published.
 execFileSync('docker',['compose','stop','n8n'],{cwd:root,stdio:'inherit',windowsHide:true});
 const command=args=>execFileSync('docker',['compose','run','--rm','--no-deps','-T','n8n',...args],{cwd:root,stdio:'inherit',windowsHide:true});
 for(const file of ['n8n-video-errors.json','n8n-video-generation.json'])command(['import:workflow','--input=/data/workflows/'+file]);
 for(const id of ['studio-video-errors','studio-video-generation'])command(['publish:workflow','--id='+id]);
 execFileSync('docker',['compose','up','-d','n8n'],{cwd:root,stdio:'inherit',windowsHide:true});
 let ready=false;for(let attempt=0;attempt<60;attempt++){try{ready=(await fetch('http://127.0.0.1:5678/healthz/readiness')).ok;}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,500));}if(!ready)throw Error('n8n chưa sẵn sàng sau khi khởi động');console.log('n8n workflow ready.');
}
