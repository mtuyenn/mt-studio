import {advance,executionDisposition} from '../workflows/video-controller.mjs';

const tasks=[
 ['snapshot','Đọc checkpoint'],['layer.edit','AI sửa riêng lớp'],['renderer.ready','Chuẩn bị renderer'],['source.read','Agent đọc một nguồn'],['evidence.commit','Lưu dữ kiện'],
 ['reference.list','Liệt kê video mẫu'],['reference.read','Agent phân tích một video mẫu'],
 ['creative.develop','Agent đạo diễn'],['creative.review','QA ý tưởng'],['creative.repair-background','Agent sửa ý tưởng nền'],['creative.repair-story','Agent sửa kịch bản'],['creative.commit','Lưu kịch bản'],
 ['source.review','Agent QA dữ kiện'],['source.repair','Agent sửa dữ kiện'],['source.commit','Duyệt dữ kiện'],
 ['scene.generate','Agent dựng một cảnh'],['scene.repair-code','Agent sửa mã cảnh'],['scene.audit','Agent QA chữ cảnh'],['scene.repair-text','Agent sửa chữ cảnh'],['art.commit','Ghép mã cảnh'],['media.assemble','Lắp giọng nhạc SFX'],
 ['edit.propose','Agent đề xuất chỉnh sửa'],['edit.image-propose','Agent sửa một ảnh'],['edit.collect-images','Thu kết quả sửa ảnh'],['edit.scene-audit','QA cảnh chỉnh sửa'],['edit.scene-text','Sửa chữ cảnh chỉnh sửa'],['edit.assemble','Lắp bản chỉnh sửa'],['edit.source-review','QA dữ kiện bản chỉnh sửa'],
 ['visual.review','Agent QA bản dựng'],['runtime.propose','Agent đề xuất vá runtime'],['runtime.audit','QA nội dung bản vá runtime'],['runtime.apply','Áp dụng bản vá runtime'],['repair.reserve','Lưu vòng sửa QA'],
 ['repair.recovery-review','QA lại checkpoint được giữ'],['repair.recovery-validate','Đánh giá đề xuất được giữ'],['repair.recovery-commit','Lưu checkpoint phục hồi'],['repair.recovery-reject','Loại đề xuất không còn phù hợp'],
 ['repair.direction','Agent đạo diễn vòng sửa'],['repair.caption','Agent sửa caption'],['repair.fidelity','QA dữ kiện đề xuất sửa'],['repair.source-repair','Agent sửa dữ kiện đề xuất'],['repair.delivery-review','QA nhịp đề xuất'],['repair.delivery-repair','Agent sửa nhịp đề xuất'],
 ['repair.scene-art','Agent vá một cảnh'],['repair.scene-audit','QA chữ cảnh vá'],['repair.scene-text','Agent sửa chữ cảnh vá'],['repair.assemble','Lắp bản vá'],
 ['repair.edit-proposal','Agent vá bản đã chỉnh sửa'],['repair.image-propose','Agent vá một ảnh theo QA'],['repair.collect-images','Thu ảnh vá QA'],['repair.edit-caption','Agent vá caption bản sửa'],['repair.edit-scene-audit','QA chữ bản vá chỉnh sửa'],['repair.edit-scene-text','Sửa chữ bản vá chỉnh sửa'],['repair.edit-assemble','Lắp bản vá chỉnh sửa'],
 ['post.prepare','Lưu vòng sửa ảnh'],['export','Xuất MP4 hoặc PNG'],['job.stop','Giữ bản dựng và dừng'],
];
const token={name:'X-Studio-Token',value:'={{ $env.N8N_STUDIO_TOKEN }}'};
function http(id,name,url,body,position,headers=[]){return {id,name,type:'n8n-nodes-base.httpRequest',typeVersion:4.2,position,retryOnFail:true,maxTries:3,waitBetweenTries:2000,parameters:{method:'POST',url,sendHeaders:true,headerParameters:{parameters:[token,...headers]},sendBody:true,specifyBody:'json',jsonBody:body,options:{timeout:3600000}}};}
export function buildWorkflows(){
 const controller={id:'controller',name:'n8n chia agent và xét vòng QA',type:'n8n-nodes-base.code',typeVersion:2,position:[600,0],parameters:{mode:'runOnceForAllItems',jsCode:'const advance = '+advance.toString()+';\nreturn advance($input.all());'}};
 const schedule={id:'schedule',name:'Tự lấy job đang chờ',type:'n8n-nodes-base.scheduleTrigger',typeVersion:1.2,position:[0,0],parameters:{rule:{interval:[{field:'seconds',secondsInterval:3}]}}};
 const webhook={id:'request',name:'Nhận yêu cầu trực tiếp',type:'n8n-nodes-base.webhook',typeVersion:2,position:[0,-180],webhookId:'studio-video-generate',parameters:{httpMethod:'POST',path:'studio-generate',responseMode:'onReceived',options:{}}};
 const authorize={id:'authorize',name:'Xác thực yêu cầu trực tiếp',type:'n8n-nodes-base.if',typeVersion:2,position:[160,-180],parameters:{conditions:{options:{caseSensitive:true,typeValidation:'strict'},conditions:[{id:'token',leftValue:"={{ $json.headers['x-studio-token'] }}",rightValue:'={{ $env.N8N_STUDIO_TOKEN }}',operator:{type:'string',operation:'equals'}}],combinator:'and'},options:{}}};
 const claim=http('claim','Nhận quyền xử lý job','http://host.docker.internal:4000/api/internal/jobs/claim',"={{ {executionId:$execution.id, ...($json.body?.draftId?{draftId:$json.body.draftId}:{})} }}",[300,0]);
 const waiting={id:'busy',name:'Tác vụ vẫn đang chạy',type:'n8n-nodes-base.if',typeVersion:2,position:[850,0],parameters:{conditions:{options:{caseSensitive:true,typeValidation:'strict'},conditions:[{id:'wait',leftValue:'={{ $json.wait === true }}',rightValue:true,operator:{type:'boolean',operation:'true',singleValue:true}}],combinator:'and'},options:{}}};
 const wait={id:'wait',name:'Chờ tác vụ cũ kết thúc',type:'n8n-nodes-base.wait',typeVersion:1.1,position:[1050,-180],webhookId:'studio-task-wait',parameters:{resume:'timeInterval',amount:2,unit:'seconds'}};
 const router={id:'route',name:'Giao đúng tác vụ',type:'n8n-nodes-base.switch',typeVersion:3.2,position:[1250,0],parameters:{mode:'expression',numberOutputs:tasks.length,output:'={{ '+JSON.stringify(tasks.map(([task])=>task))+'.indexOf($json.task) }}'}};
 const nodes=[schedule,webhook,authorize,claim,controller,waiting,wait,router,...tasks.map(([task,name],i)=>http('task-'+task,name,"={{ 'http://host.docker.internal:4000/api/internal/jobs/'+$json.draftId+'/tasks/'+$json.task }}",'={{ {requestId:$json.requestId,args:$json.args,cursor:$json.cursor,label:'+JSON.stringify(name)+'} }}',[1500+Math.floor(i/12)*340,(i%12)*150], [{name:'X-Studio-Run',value:'={{ $json.runId }}'}]))];
 const connections={};
 const edge=(from,to,index=0)=>{connections[from]??={main:[]};connections[from].main[index]??=[];connections[from].main[index].push({node:to,type:'main',index:0});};
 edge(schedule.name,claim.name);edge(webhook.name,authorize.name);edge(authorize.name,claim.name);edge(claim.name,controller.name);edge(controller.name,waiting.name);edge(waiting.name,wait.name,0);edge(waiting.name,router.name,1);edge(wait.name,router.name);
 for(const [i,[,name]] of tasks.entries()){edge(router.name,name,i);edge(name,controller.name);}
 const main={id:'studio-video-generation',name:'Studio · n8n điều phối agent và QA',active:false,nodes,connections,settings:{executionOrder:'v1',executionTimeout:7200,errorWorkflow:'studio-video-errors',saveDataSuccessExecution:'none',saveDataErrorExecution:'all'}};
 const trigger={id:'error',name:'Lỗi execution n8n',type:'n8n-nodes-base.errorTrigger',typeVersion:1,position:[0,0],parameters:{}};
 const state=http('execution-state','Đọc trạng thái execution',"={{ 'http://host.docker.internal:4000/api/internal/executions/'+$json.execution.id }}",'={{ {} }}',[250,0]);
 state.parameters.method='GET';delete state.parameters.sendBody;delete state.parameters.specifyBody;delete state.parameters.jsonBody;
 const disposition={id:'execution-disposition',name:'n8n quyết định phục hồi hay dừng',type:'n8n-nodes-base.code',typeVersion:2,position:[500,0],parameters:{mode:'runOnceForAllItems',jsCode:'const decide = '+executionDisposition.toString()+";\nreturn decide($('Lỗi execution n8n').first().json,$input.first().json);"}};
 const record=http('record','Lưu quyết định đúng execution',"={{ 'http://host.docker.internal:4000/api/internal/executions/'+$json.executionId+'/finish' }}","={{ {action:$json.action,message:$json.message} }}",[750,0]);
 const errors={id:'studio-video-errors',name:'Studio · Lưu lỗi workflow',active:false,nodes:[trigger,state,disposition,record],connections:{[trigger.name]:{main:[[{node:state.name,type:'main',index:0}]]},[state.name]:{main:[[{node:disposition.name,type:'main',index:0}]]},[disposition.name]:{main:[[{node:record.name,type:'main',index:0}]]}},settings:{executionOrder:'v1',saveDataSuccessExecution:'none',saveDataErrorExecution:'all'}};
 return new Map([['n8n-video-generation.json',main],['n8n-video-errors.json',errors]]);
}
