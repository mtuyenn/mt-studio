import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');
async function env(file,values){let text=await readFile(file,'utf8').catch(()=> '');for(const [key,value] of Object.entries(values)){const pattern=new RegExp('^'+key+'=.*$','m');text=pattern.test(text)?text.replace(pattern,key+'='+value):text+'\n'+key+'='+value;}await writeFile(file,text.trim()+'\n');}
const backend=path.join(root,'src/main/backend/.env');const current=await readFile(backend,'utf8').catch(()=> '');const token=/^N8N_STUDIO_TOKEN=(.+)$/m.exec(current)?.[1]||randomBytes(32).toString('hex');
await env(backend,{N8N_STUDIO_TOKEN:token,AGY_MODEL:'gemini-3.8-flash-high',AGY_TIMEOUT_SECONDS:'480'});await env(path.join(root,'.env'),{N8N_STUDIO_TOKEN:token});
const hook={id:'studio-request',name:'Nhận yêu cầu',type:'n8n-nodes-base.webhook',typeVersion:2,position:[0,0],webhookId:'studio-video-generate',parameters:{httpMethod:'POST',path:'studio-generate',responseMode:'onReceived',options:{}}};
const guard={id:'studio-authorize',name:'Xác thực Studio',type:'n8n-nodes-base.if',typeVersion:2,position:[200,0],parameters:{conditions:{options:{caseSensitive:true,typeValidation:'strict'},conditions:[{id:'token',leftValue:"={{ $json.headers['x-studio-token'] }}",rightValue:'={{ $env.N8N_STUDIO_TOKEN }}',operator:{type:'string',operation:'equals'}}],combinator:'and'},options:{}}};
const branch={id:'studio-kind',name:'Chỉnh sửa hay tạo mới',type:'n8n-nodes-base.if',typeVersion:2,position:[400,0],parameters:{conditions:{options:{caseSensitive:true,typeValidation:'strict'},conditions:[{id:'kind',leftValue:'={{ $json.body.kind }}',rightValue:'edit',operator:{type:'string',operation:'equals'}}],combinator:'and'},options:{}}};
const steps=['evidence','creative','qa','art','media','visual','render','edit'];
const labels={evidence:'Đọc nguồn và xác nhận dữ kiện',creative:'Nội dung và chỉ đạo hình ảnh',qa:'QA trước khi dựng hình',art:'Dựng từng cảnh Remotion',media:'Giọng đọc nhạc và SFX',visual:'Xem hình và tự sửa',render:'Xuất MP4 hoặc PNG',edit:'Sửa theo câu lệnh'};
const nodes=[hook,guard,branch,...steps.map((step,i)=>({id:'studio-'+step,name:labels[step],type:'n8n-nodes-base.httpRequest',typeVersion:4.2,position:[650+i*220,step==='edit'?-200:0],parameters:{method:'POST',url:"={{ 'http://host.docker.internal:4000/api/internal/jobs/' + $('Nhận yêu cầu').first().json.body.draftId + '/steps/"+step+"' }}",sendHeaders:true,headerParameters:{parameters:[{name:'X-Studio-Token',value:'={{ $env.N8N_STUDIO_TOKEN }}'},{name:'X-Studio-Run',value:"={{ $('Nhận yêu cầu').first().json.body.runId }}"}]},options:{timeout:3600000}}}))];
const connections={};const edge=(from,to,index=0)=>{connections[from]??={main:[]};connections[from].main[index]??=[];connections[from].main[index].push({node:to,type:'main',index:0});};
edge(hook.name,guard.name);edge(guard.name,branch.name);edge(branch.name,labels.edit);edge(branch.name,labels.evidence,1);
for(const [a,b] of [['evidence','creative'],['creative','qa'],['qa','art'],['art','media'],['media','visual'],['edit','visual'],['visual','render']])edge(labels[a],labels[b]);
const workflow={id:'studio-video-generation',name:'Studio · AI → Remotion → Visual Check → MP4',active:false,nodes,connections,settings:{executionOrder:'v1',executionTimeout:7200,saveDataSuccessExecution:'none',saveDataErrorExecution:'all'}};
await writeFile(path.join(root,'workflows/n8n-video-generation.json'),JSON.stringify(workflow,null,2));console.log('Prepared n8n workflow and local credentials.');
if(process.argv.includes('--install')){
 execFileSync('docker',['compose','up','-d','n8n'],{cwd:root,stdio:'inherit',windowsHide:true});
 execFileSync('docker',['exec','marketing-n8n','n8n','import:workflow','--input=/data/workflows/n8n-video-generation.json'],{cwd:root,stdio:'inherit',windowsHide:true});
 execFileSync('docker',['exec','marketing-n8n','n8n','publish:workflow','--id=studio-video-generation'],{cwd:root,stdio:'inherit',windowsHide:true});
 execFileSync('docker',['compose','restart','n8n'],{cwd:root,stdio:'inherit',windowsHide:true});
 let ready=false;for(let attempt=0;attempt<60;attempt++){try{ready=(await fetch('http://127.0.0.1:5678/healthz/readiness')).ok;}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,500));}if(!ready)throw Error('n8n chưa sẵn sàng sau khi khởi động');console.log('n8n workflow ready.');
}
