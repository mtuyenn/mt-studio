// Embedded verbatim in the n8n Code node. No backend module imports or local agent calls.
// HTTP Request nodes execute the emitted assignments; this function owns every branch and budget.
export function advance(items) {
 const input=items.map(item=>item.json);
 if(!input.length)return [];
 if(!input[0].cursor){
  const job=input[0];if(!job.claimed)return [];
  const cursor={executionId:String(job.executionId),sequence:1,waiting:'snapshot',concurrency:1};
  return [{json:{draftId:job.draftId,runId:job.runId,task:'snapshot',args:{},requestId:cursor.executionId+'-1-0',cursor}}];
 }
 const first=input[0],c=JSON.parse(JSON.stringify(first.cursor));
 const incoming=[...(c.accumulated||[]),...input];c.accumulated=[];
 const emit=(task,args,waiting)=>{
  c.sequence++;c.waiting=waiting;
  return [{json:{draftId:first.draftId,runId:first.runId,task,args:args||{},requestId:c.executionId+'-'+c.sequence+'-0',cursor:JSON.parse(JSON.stringify(c))}}];
 };
 const stop=(message,reason='review-needed')=>emit('job.stop',{message:String(message).slice(0,3900),reason,...(c.round?{round:c.round}:{})},'stopped');
 const busy=incoming.filter(item=>item.result?.kind==='busy');
 if(busy.length){
  c.accumulated=incoming.filter(item=>item.result?.kind!=='busy').map(({task,args,result})=>({task,args,result}));
  return busy.map(item=>({json:{...item,cursor:JSON.parse(JSON.stringify(c)),wait:true}}));
 }
 const failure=incoming.find(item=>item.result?.ok===false);
 if(failure){
  if(failure.task==='visual.review'&&failure.result.kind==='render'){
   if(failure.result.scenes?.length!==1)return stop('Lỗi render chưa xác định được một cảnh để vá: '+failure.result.message);
   c.runtimeScene=failure.result.scenes[0];c.runtimeAttempts??={};
   if((c.runtimeAttempts[c.runtimeScene]||0)>=2)return stop('Cảnh chưa chạy được sau 2 lượt sửa runtime.','runtime-repair-exhaustion');
   c.runtimeAttempts[c.runtimeScene]=(c.runtimeAttempts[c.runtimeScene]||0)+1;return emit('runtime.propose',{},'runtime.proposed');
  }
  if(failure.task==='job.stop')throw Error(failure.result.message);
  if(failure.result.kind==='revision')return stop(failure.result.message);
  return stop(failure.task+': '+failure.result.message,failure.result.kind==='quota'?'quota':'task-failed');
 }
 const result=first.result||{};
 const nextBatch=()=>{
  if(!c.batch.pending.length){const all=c.batch.results,after=c.batch.after;delete c.batch;return route(after,all);}
  const ids=c.batch.pending.splice(0,c.concurrency);c.sequence++;c.waiting='batch';
  return ids.map((id,index)=>({json:{draftId:first.draftId,runId:first.runId,task:c.batch.task,args:{...c.batch.args,[c.batch.field]:id},requestId:c.executionId+'-'+c.sequence+'-'+index,cursor:JSON.parse(JSON.stringify(c))}}));
 };
 const batch=(task,ids,after,args={},field='sceneId')=>{
  c.batch={task,pending:[...ids],results:[],after,args,field};return nextBatch();
 };
 const visual=()=>emit('visual.review',{},'visual.reviewed');
 const generation=()=>{
  if(!c.completed.evidence)return emit('renderer.ready',{},'renderer.ready');
  if(!c.completed.creative)return c.referencesPrepared?emit('creative.develop',{},'creative.developed'):emit('reference.list',{},'references.listed');
  if(!c.completed.qa)return emit('source.review',{},'source.reviewed');
  if(!c.completed.art)return batch('scene.generate',c.scenes,'art.generated');
  if(!c.completed.media)return emit('media.assemble',{},'media.assembled');
  return visual();
 };
 const editProposal=()=>emit('edit.propose',{},'edit.proposed');
 const repairStart=()=>{
  if(c.request){
   if(c.repairImages?.length)return batch('repair.image-propose',c.repairImages,'repair.images',{round:c.round});
   return emit('repair.edit-proposal',{round:c.round},'repair.edit-proposed');
  }
  return emit('repair.direction',{round:c.round},'repair.directed');
 };
 const repairFidelity=()=>emit('repair.fidelity',{round:c.round},'repair.fidelity');
 const repairEditedAudit=ids=>batch('repair.edit-scene-audit',ids,'repair.edit-audited',{round:c.round});
 const artAudit=ids=>{c.artAuditTargets=ids;return batch('scene.audit',ids,'art.audited');};
 const route=(phase,values=[])=>{
  const value=values[0]?.result||result;
  switch(phase){
   case 'snapshot':{
    const s=value;c.completed=s.completed;c.concurrency=s.concurrency;c.request=s.request;c.format=s.format;c.scenes=s.scenes;c.sources=s.sources;c.imageScenes=s.imageScenes;c.preservedArt=s.preservedArt;
    c.creativeRepairs=s.creativeRepairs;c.sourceRepairs=s.sourceRepairs;c.runtimeAttempts=s.runtimeAttempts||{};c.postRepairs=s.postRepairs;c.roughRounds=s.rounds.filter(r=>r.status!=='rejected').length;
    c.referencesPrepared=s.referencesPrepared;
    if(s.status==='done')return [];
    if(s.revisionValid===false)return stop('Requested edit revision changed; open the current draft before editing.');
    if(s.layerEdit)return emit('layer.edit',{},'layer.edited');
    if(s.runtimePending){c.runtimeScene=s.runtimePending.scene;return emit(s.runtimePending.status==='proposed'?'runtime.audit':'runtime.propose',{},s.runtimePending.status==='proposed'?'runtime.audited':'runtime.proposed');}
    if(s.completed.visual)return emit('export',{},'exported');
    const pending=s.rounds.find(r=>['pending','directed'].includes(r.status));
    if(pending){
     c.round=pending.number;c.repairCaption=pending.caption;c.repairImages=pending.imageScenes;c.sourceCorrections=pending.sourceCorrections;c.deliveryCorrections=pending.deliveryCorrections;
     if(pending.legacy)return emit('repair.recovery-review',{round:c.round},'recovery.reviewed');
     if(pending.hasProposal){
      if(c.request){c.repairEditScenes=pending.editScenes;return c.repairCaption?emit('repair.edit-caption',{round:c.round},'repair.edit-captioned'):repairEditedAudit(c.repairEditScenes);}
      c.repairScenes=pending.sceneIds;return repairFidelity();
     }
     return repairStart();
    }
    if(s.retainedCut||s.runtimeRecovery||s.assembledRepair)return visual();
    if(s.request)return s.completed.edit?emit('edit.source-review',{},'edit.source-reviewed'):editProposal();
    return generation();
   }
   case 'layer.edited':return [];
   case 'recovered':return emit('snapshot',{},'snapshot');
   case 'recovery.reviewed':return emit(value.pass||!value.hasProposal?'repair.recovery-commit':'repair.recovery-validate',{round:c.round},value.pass||!value.hasProposal?'recovered':'recovery.validated');
   case 'recovery.validated':return emit(value.compatible?'repair.recovery-commit':'repair.recovery-reject',{round:c.round},'recovered');
   case 'renderer.ready':return batch('source.read',c.sources,'sources.read',{},'sourceId');
   case 'sources.read':return emit('evidence.commit',{},'evidence.committed');
   case 'evidence.committed':c.completed.evidence=true;return generation();
   case 'references.listed':return batch('reference.read',value.names||[],'references.ready',{},'referenceName');
   case 'references.ready':c.referencesPrepared=true;return emit('creative.develop',{},'creative.developed');
   case 'creative.developed':return emit('creative.review',{},'creative.reviewed');
   case 'creative.reviewed':
    c.creativeRepairs=value.repairCount||0;
    if(value.pass)return emit('creative.commit',{},'creative.committed');
    if(c.creativeRepairs>=3)return stop('Kịch bản còn lỗi sau 3 vòng sửa do n8n điều phối.');
    return emit(value.finding?.duplicateReason?'creative.repair-background':'creative.repair-story',{},'creative.repaired');
   case 'creative.repaired':return emit('creative.review',{},'creative.reviewed');
   case 'creative.committed':c.completed.creative=true;return generation();
   case 'source.reviewed':
    if(value.pass)return emit('source.commit',{},'source.committed');
    if(c.sourceRepairs>=2)return stop('Dữ kiện chưa đạt sau 2 vòng sửa.','two-round-exhaustion');
    return emit('source.repair',{},'source.repaired');
   case 'source.repaired':c.sourceRepairs++;return emit('source.review',{},'source.reviewed');
   case 'source.committed':c.completed.qa=true;c.scenes=value.scenes;return generation();
   case 'art.generated':{
    const failed=values.filter(v=>!v.result.compiled).map(v=>v.args.sceneId);
    c.artAuditTargets=c.scenes;
    return failed.length?batch('scene.repair-code',failed,'art.compiled'):artAudit(c.scenes);
   }
   case 'art.compiled':
    if(values.some(v=>!v.result.compiled))return stop('Mã cảnh vẫn chưa biên dịch sau lượt sửa.');
    return artAudit(c.artAuditTargets);
   case 'art.audited':{
    const failed=values.filter(v=>!v.result.pass);
    if(failed.some(v=>v.result.corrections>=3))return stop('Chữ trong cảnh chưa đạt sau 3 vòng sửa.');
    return failed.length?batch('scene.repair-text',failed.map(v=>v.args.sceneId),'art.text-fixed'):emit('art.commit',{},'art.committed');
   }
   case 'art.text-fixed':{
    const ids=values.map(v=>v.args.sceneId),failed=values.filter(v=>!v.result.compiled).map(v=>v.args.sceneId);c.artAuditTargets=ids;
    return failed.length?batch('scene.repair-code',failed,'art.compiled'):artAudit(ids);
   }
   case 'art.committed':c.completed.art=true;return generation();
   case 'media.assembled':c.completed.media=true;return visual();
   case 'edit.proposed':
    if(value.assembled)return emit('edit.assemble',{},'edit.assembled');
    return c.imageScenes?.length?batch('edit.image-propose',c.imageScenes,'edit.images'):batch('edit.scene-audit',value.scenes||[],'edit.audited');
   case 'edit.images':return emit('edit.collect-images',{},'edit.collected');
   case 'edit.collected':return batch('edit.scene-audit',value.scenes||[],'edit.audited');
   case 'edit.audited':{
    const failed=values.filter(v=>!v.result.pass);
    if(failed.some(v=>v.result.corrections>=2))return stop('Cảnh chỉnh sửa chưa đạt sau 2 vòng sửa chữ.');
    return failed.length?batch('edit.scene-text',failed.map(v=>v.args.sceneId),'edit.text-fixed'):emit('edit.assemble',{},'edit.assembled');
   }
   case 'edit.text-fixed':return batch('edit.scene-audit',values.map(v=>v.args.sceneId),'edit.audited');
   case 'edit.assembled':return emit('edit.source-review',{},'edit.source-reviewed');
   case 'edit.source-reviewed':return value.pass?visual():stop('Bản chỉnh sửa chưa đạt QA dữ kiện: '+JSON.stringify(value.issues));
   case 'runtime.proposed':return emit('runtime.audit',{},'runtime.audited');
   case 'runtime.audited':
    if(value.pass)return emit('runtime.apply',{},'runtime.applied');
    if(c.runtimeAttempts[c.runtimeScene]>=2)return stop('Bản vá runtime chưa đạt sau 2 đề xuất.','runtime-repair-exhaustion');
    c.runtimeAttempts[c.runtimeScene]++;return emit('runtime.propose',{},'runtime.proposed');
   case 'runtime.applied':return visual();
   case 'visual.reviewed':
    if(value.pass)return emit('export',{},'exported');
    if(c.request&&c.imageScenes?.length&&value.issues.some(i=>i.blocking&&(i.scope||!c.imageScenes.includes(i.sceneId))))return stop('QA phát hiện lỗi ngoài các cảnh ảnh đã chọn. Bản dựng được giữ để xem lại.');
    if(c.preservedArt)return stop('Đã giữ nguyên cảnh theo yêu cầu; bản dựng còn nhận xét cần xem lại.','preserve-scenes');
    if(c.format==='post'){
     if(c.postRepairs>=2)return stop('Ảnh còn lỗi sau 2 vòng sửa.');
     c.postRepairs++;c.imageScenes=[];return emit('post.prepare',{round:c.postRepairs},'post.prepared');
    }
    if(value.rounds>=2)return stop('Bản dựng còn lỗi sau 2 vòng sửa. MP4 hiện tại được giữ để xem lại.');
    return emit('repair.reserve',{reviewKey:value.key},'repair.reserved');
   case 'post.prepared':return editProposal();
   case 'repair.reserved':c.round=value.round;c.repairCaption=value.caption;c.sourceCorrections=0;c.deliveryCorrections=0;c.repairImages=value.imageScenes||[];return repairStart();
   case 'repair.directed':
    c.repairScenes=value.scenes;
    return c.repairCaption?emit('repair.caption',{round:c.round},'repair.captioned'):repairFidelity();
   case 'repair.captioned':return repairFidelity();
   case 'repair.fidelity':
    c.sourceCorrections=value.sourceCorrections||0;c.repairScenes=value.scenes;
    if(value.pass)return emit('repair.delivery-review',{round:c.round},'repair.delivery-reviewed');
    if(c.sourceCorrections>=2)return stop('Đề xuất sửa chưa đạt dữ kiện sau 2 lượt vá.');
    return emit('repair.source-repair',{round:c.round},'repair.source-fixed');
   case 'repair.source-fixed':return repairFidelity();
   case 'repair.delivery-reviewed':
    c.deliveryCorrections=value.deliveryCorrections||0;c.repairScenes=value.scenes;
    if(value.pass)return batch('repair.scene-art',c.repairScenes,'repair.art',{round:c.round});
    if(c.deliveryCorrections>=2)return stop('Đề xuất sửa chưa đạt nhịp và mức độ chi tiết sau 2 lượt sửa.');
    return emit('repair.delivery-repair',{round:c.round},'repair.delivery-fixed');
   case 'repair.delivery-fixed':return repairFidelity();
   case 'repair.art':return batch('repair.scene-audit',values.map(v=>v.args.sceneId),'repair.audited',{round:c.round});
   case 'repair.audited':{
    const failed=values.filter(v=>!v.result.pass);
    if(failed.some(v=>v.result.corrections>=2))return stop('Cảnh vá chưa đạt QA chữ sau 2 lượt sửa.');
    return failed.length?batch('repair.scene-text',failed.map(v=>v.args.sceneId),'repair.text-fixed',{round:c.round}):emit('repair.assemble',{round:c.round},'repair.assembled');
   }
   case 'repair.text-fixed':return batch('repair.scene-audit',values.map(v=>v.args.sceneId),'repair.audited',{round:c.round});
   case 'repair.images':return emit('repair.collect-images',{round:c.round},'repair.images-collected');
   case 'repair.images-collected':return emit('repair.edit-proposal',{round:c.round},'repair.edit-proposed');
   case 'repair.edit-proposed':
    c.repairEditScenes=value.scenes;
    return c.repairCaption?emit('repair.edit-caption',{round:c.round},'repair.edit-captioned'):repairEditedAudit(c.repairEditScenes);
   case 'repair.edit-captioned':return repairEditedAudit(c.repairEditScenes);
   case 'repair.edit-audited':{
    const failed=values.filter(v=>!v.result.pass);
    if(failed.some(v=>v.result.corrections>=2))return stop('Cảnh chỉnh sửa còn lỗi sau 2 lượt vá chữ.');
    return failed.length?batch('repair.edit-scene-text',failed.map(v=>v.args.sceneId),'repair.edit-text-fixed',{round:c.round}):emit('repair.edit-assemble',{round:c.round},'repair.assembled');
   }
   case 'repair.edit-text-fixed':return repairEditedAudit(values.map(v=>v.args.sceneId));
   case 'repair.assembled':return c.request?emit('edit.source-review',{},'edit.source-reviewed'):visual();
   case 'exported':case 'stopped':return [];
   default:throw Error('Unknown n8n workflow phase: '+phase);
  }
 };
 if(c.waiting==='batch'){
  c.batch.results.push(...incoming.map(({task,args,result})=>({task,args,result})));return nextBatch();
 }
 return route(c.waiting,incoming);
}

// Error and crash policy runs in n8n. The backend only applies this disposition.
export function executionDisposition(event,state){
 if(!state.found)return [];
 const error=event.execution?.error||{};
 const requeue=error.name==='WorkflowCrashedError'&&state.recoveries<2;
 return [{json:{executionId:String(event.execution.id),action:requeue?'requeue':'fail',message:String(error.message||'n8n execution failed').slice(0,3900)}}];
}
