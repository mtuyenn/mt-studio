import {previousPictures} from '../services/designPictures';
import {visualReviewVersion,requiresNewRequest,duration} from '../../../../shared/types';
import {Router} from 'express';
import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {internalAccess as internal} from '../services/internalAccess';
import {z} from 'zod';
import {db,transaction,Problem,storage} from '../config/db';
import {detail,listDrafts,draftStatus,approve,saveVersion,skills,getSkill,putSkill} from '../models/studio';
import {upload} from '../middlewares/upload';
import {draftForm,submit} from '../controllers/ingestion';
import {validate} from '../services/validate';
import {queueLayerEdit} from '../services/layerEditQueue';
import {draftWorkspace,exportVersion,savedExport} from '../services/render';
import {voice} from '../services/voice';
import {replaceVoice} from '../services/video';
import {inspectImage} from '../services/ingest';
import {checkEcosystemStatus,saveEcosystemConfig,dispatchApprovedVersion,publicationStatus,resolvePublication,previewPublication,syncPublications,recordPublished} from '../services/integrations';
import {remoteChannels} from '../services/buffer';
import {accountInput,publishingAccounts,bindPublishingAccount,disablePublishingAccount} from '../services/publishingAccounts';
import {claimJob,executionState,completeExecution} from '../jobs/queue';
import {runDispatchedTask,taskNames} from '../jobs/tasks';
import {model} from '../services/agents/cli';
import {cancelJob} from '../services/activity';
import {sourceGateVersion} from '../services/fidelity';
import {assetsIn,removeUnused} from '../services/retention';
import {deleteDraft} from '../services/deleteDraft';
import {telegramRoutes} from './telegram';
import {canRefreshCutReview} from '../services/roughCut';
import {queueTimelineEdit,timelineEditRequest} from '../services/editQueue';
import {archiveRevision,revisionHistory,restoreRevision} from '../services/revisions';
import {backupStatus,startBackup,backupRunning} from '../services/backup';
import {productionBoard} from '../services/productionBoard';
import {exportStatus} from '../services/exportStatus';
export const api=Router();
api.use('/telegram',telegramRoutes);
api.get('/backups',async(_,res)=>res.json(await backupStatus()));
api.post('/backups',(_,res)=>res.status(202).json(startBackup()));
api.get('/production',async(req,res)=>res.json(await productionBoard(req.query)));
api.get('/health',async(_,res)=>{await db.query('SELECT 1');res.json({status:'ok',renderer:'remotion',model,orchestrator:'n8n',sourceGateVersion,roughCutReviewVersion:visualReviewVersion});});
api.get('/skills',async(_,res)=>res.json(await skills()));
api.put('/skills/:id',async(req,res)=>{const value=z.object({name:z.string().min(1),instructions:z.string().min(1),settings:z.record(z.string(),z.unknown()).default({})}).parse(req.body);await putSkill({...value,id:z.string().uuid().parse(req.params.id)});res.json(await getSkill(req.params.id));});
api.post('/asset',upload(8).single('file'),async(req,res)=>{if(!req.file||!req.file.mimetype.startsWith('image/'))throw new Problem(400,'Hãy chọn ảnh');const media='/media/uploads/'+req.file.filename;await inspectImage(media);res.json({media});});
api.get('/integrations',async(_,res)=>res.json(await checkEcosystemStatus()));
api.put('/integrations',async(req,res)=>{const schema=z.object({n8nUrl:z.string().url().optional(),bufferApiKey:z.string().max(2000).optional()}).strict();await saveEcosystemConfig(schema.parse(req.body));res.json(await checkEcosystemStatus());});
api.get('/integrations/channels',async(_,res)=>res.json(await remoteChannels()));
api.get('/publishing/accounts',async(req,res)=>res.json(await publishingAccounts(req.query.skillId?z.string().uuid().parse(req.query.skillId):undefined)));
api.post('/publishing/accounts',async(req,res)=>res.json(await bindPublishingAccount(accountInput.parse(req.body))));
api.post('/publishing/accounts/:id/disable',async(req,res)=>res.json(await disablePublishingAccount(z.string().uuid().parse(req.params.id))));
api.get('/integrations/n8n-workflow',(_,res)=>res.download(path.resolve('../../../workflows/n8n-video-generation.json'),'n8n-video-generation.json'));
api.post('/internal/jobs/claim',internal,async(req,res)=>{
 const value=z.object({executionId:z.string().min(1).max(100),draftId:z.string().uuid().optional()}).parse(req.body);
 res.json(await claimJob(value.executionId,value.draftId));
});
api.get('/internal/executions/:id',internal,async(req,res)=>res.json(await executionState(z.string().min(1).max(100).parse(req.params.id))));
api.post('/internal/executions/:id/finish',internal,async(req,res)=>{
 const {message,action}=z.object({message:z.string().min(1).max(4000),action:z.enum(['fail','requeue'])}).parse(req.body);
 res.json(await completeExecution(z.string().min(1).max(100).parse(req.params.id),action,message));
});
api.post('/internal/jobs/:id/tasks/:task',internal,async(req,res)=>{
 const assignment=z.object({requestId:z.string().min(1).max(200),label:z.string().min(1).max(200).optional(),cursor:z.unknown().optional(),args:z.object({sceneId:z.string().min(1).max(100).optional(),sourceId:z.number().int().positive().optional(),referenceName:z.string().min(1).max(300).optional(),round:z.number().int().positive().optional(),reason:z.string().max(100).optional(),message:z.string().max(4000).optional(),reviewKey:z.string().optional()}).optional()}).parse(req.body);
 const result=await runDispatchedTask(z.string().uuid().parse(req.params.id),z.enum(taskNames).parse(req.params.task),z.string().uuid().parse(req.get('X-Studio-Run')),assignment);
 if(!res.destroyed)res.json(result);
});
api.post('/internal/drafts/:id/published',internal,async(req,res)=>{const receipt=z.object({attemptId:z.string().uuid(),status:z.literal('published'),revision:z.number().int().positive(),platform:z.enum(['tiktok','facebook','threads','youtube','instagram']),postId:z.string().min(1),url:z.string().url(),publishedAt:z.string().datetime()}).parse(req.body);res.json(await recordPublished(z.string().uuid().parse(req.params.id),receipt));});
api.get('/drafts',async(_,res)=>res.json(await listDrafts()));
api.post('/drafts',upload(Object.keys(draftForm.shape).length).array('files',10),submit);
api.get('/drafts/:id',async(req,res)=>res.json(await detail(req.params.id)));
api.delete('/drafts/:id',async(req,res)=>{const body=z.object({expectedRevision:z.number().int().positive().nullable()}).parse(req.body);res.json(await deleteDraft(z.string().uuid().parse(req.params.id),body.expectedRevision));});
api.get('/drafts/:id/revisions',async(req,res)=>res.json(await revisionHistory(z.string().uuid().parse(req.params.id))));
api.post('/drafts/:id/revisions/:revision/restore',async(req,res)=>{const expected=z.number().int().positive().parse(req.body.expectedRevision);await restoreRevision(z.string().uuid().parse(req.params.id),z.coerce.number().int().positive().parse(req.params.revision),expected);res.json(await detail(req.params.id));});
api.get('/drafts/:id/status',async(req,res)=>res.json(await draftStatus(z.string().uuid().parse(req.params.id))));
api.use('/drafts/:id',async(req,_res,next)=>{
 if(!['GET','HEAD'].includes(req.method)&&(await detail(req.params.id)).state.deleteCleanup)throw new Problem(409,'Bản nháp đang được xóa');
 if(!['GET','HEAD'].includes(req.method)&&!['/approve','/dispatch'].includes(req.path)){
  const d=await detail(req.params.id);
  if(d.output?.finalized)throw new Problem(409,'Bản cũ chỉ còn MP4; dữ liệu biên tập đã bị thu hồi.');
 }
 next();
});
api.post('/drafts/:id/regenerate',async(req,res)=>{
 const d=await detail(req.params.id);if(d.published||['running','queued'].includes(d.status))throw new Problem(409,'Chỉ dựng lại bản nháp đã dừng, chưa đăng');
 const {designNote}=z.object({designNote:z.string().trim().max(2500).optional()}).parse(req.body||{});
 const archive=path.join(storage,'roughcuts',d.id,'history');await mkdir(archive,{recursive:true});
 const priorPictures=designNote?await previousPictures(d.state,archive):[];
 const file=path.join(archive,Date.now()+'.json');await writeFile(file,JSON.stringify({plan:d.plan,state:d.state,events:d.events,output:d.output,export_path:d.export_path},null,2));
 const run=crypto.randomUUID();await transaction(async cx=>{
  const [heads]=await cx.query<import('mysql2').RowDataPacket[]>('SELECT d.output,d.published,d.publishing,j.status,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[d.id]);const head=heads[0];
  if(!head||head.published||head.publishing?.length||head.output?.finalized||!['done','failed'].includes(head.status)||head.state.deleteCleanup||(head.output?.id??null)!==(d.output?.id??null)||head.state.run!==d.state.run)throw new Problem(409,'Bản nháp đã thay đổi hoặc đang có lịch đăng');
  await archiveRevision(cx,d.id);
  await cx.query("UPDATE jobs SET status='queued',progress=0,stage='Dựng lại từ tài liệu gốc',error=NULL,plan=NULL,state=?,events=JSON_ARRAY() WHERE draft_id=?",[JSON.stringify({run,previous:file,designNote,priorpictures:priorPictures}),d.id]);
 });res.status(202).json({id:d.id,run,previous:file});
});
api.post('/drafts/:id/stop',async(req,res)=>{
 const d=await detail(req.params.id),run=crypto.randomUUID();
 const [result]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs SET status='failed',stage='Đã dừng theo yêu cầu',error=NULL,state=JSON_SET(state,'$.run',?,'$.dispatchrun',?,'$.stopreason','paused','$.activity.status','paused','$.activity.finished',?) WHERE draft_id=? AND state->>'$.run'=? AND status IN ('running','queued')",[run,crypto.randomUUID(),Date.now(),d.id,d.state.run]);
 if(!result.affectedRows)throw new Problem(409,'Tác vụ không còn chạy');
 cancelJob(d.id,d.state.run);res.json(await detail(d.id));
});
api.post('/drafts/:id/retry',async(req,res)=>{const d=await detail(req.params.id);if(d.state.deleteCleanup)throw new Problem(409,'Bản nháp đang được xóa. Hãy tiếp tục xóa thay vì chạy lại.');if(d.state.stopreason==='quota'&&Number(d.state.quota?.retryAt)>Date.now())throw new Problem(429,d.error||'Model chưa mở lại quota. Checkpoint đã được giữ.');if(d.state.stopreason==='maintenance')throw new Problem(409,'Backend đang được sửa. Checkpoint được giữ đến khi kiểm thử xong.');if(requiresNewRequest(d)&&!await canRefreshCutReview(d))throw new Problem(409,'Bản cắt cần xem lại. Hãy gửi yêu cầu chỉnh sửa thay vì chạy lại cùng lượt.');const [r]=await db.query<import('mysql2').ResultSetHeader>("UPDATE jobs SET status='queued',stage='Tiếp tục từ công đoạn lỗi',error=NULL,state=JSON_SET(state,'$.dispatchrecoveries',0) WHERE draft_id=? AND status='failed'",[req.params.id]);if(!r.affectedRows)throw new Problem(409,'Chỉ thử lại tác vụ gặp lỗi');res.json({ok:true});});
api.put('/drafts/:id/output',async(req,res)=>{const d=await detail(req.params.id);if(['queued','running'].includes(d.status))throw new Problem(409,'Đang có tác vụ chỉnh sửa');const old=[...assetsIn(d.output?.timeline),...(d.export_path?[d.export_path]:[])];const t=validate(req.body.timeline,d);const revision=z.number().int().positive().parse(req.body.expectedRevision);const caption=z.string().max(20000).parse(req.body.caption);await saveVersion(d.id,revision,caption,t,false,revision);await removeUnused(old);res.json(await detail(d.id));});
api.post('/drafts/:id/chat-edit',async(req,res)=>{const d=await detail(req.params.id),request=timelineEditRequest.parse(req.body);await queueTimelineEdit(d,request,req.body.timeline);res.status(202).json(await detail(d.id));});
api.post('/drafts/:id/layer-edit',async(req,res)=>{
 res.status(202).json(await queueLayerEdit(req.params.id,req.body));
});
api.post('/drafts/:id/voice',async(req,res)=>{const d=await detail(req.params.id);const t=validate(req.body.timeline,d);const {id,text,spoken}=z.object({id:z.string(),text:z.string().min(1),spoken:z.string().optional()}).parse(req.body);const segment=await voice(text,d.brand,spoken);res.json({timeline:replaceVoice(t,id,text,segment),media:segment.media});});
api.post('/drafts/:id/approve',async(req,res)=>{
 const candidate=await detail(req.params.id);
 const revision=z.number().int().positive().parse(req.body.expectedRevision);
 if(candidate.output?.id!==revision||['running','queued'].includes(candidate.status))throw new Problem(409,'Bản dựng đã thay đổi hoặc đang chạy');
 if(candidate.format==='video'&&!candidate.export_path){
  const file=await exportVersion(candidate.output,'final',undefined,{id:candidate.id});
  const [saved]=await db.query<import('mysql2').ResultSetHeader>("UPDATE drafts SET export_path=? WHERE id=? AND output->>'$.id'=? AND published IS NULL",[file,candidate.id,String(revision)]);
  if(!saved.affectedRows)throw new Problem(409,'Bản dựng đã thay đổi');
 }
 if(candidate.format==='video'&&candidate.export_path)await savedExport(candidate.export_path,candidate.output.finalized?.frames??duration(candidate.output.timeline),candidate.output.finalized);
 await approve(req.params.id,z.number().int().positive().parse(req.body.expectedRevision));res.json(await detail(req.params.id));});
api.get('/drafts/:id/publication',async(req,res)=>res.json(await publicationStatus(z.string().uuid().parse(req.params.id))));
api.post('/drafts/:id/publication/preview',async(req,res)=>res.json(await previewPublication(await detail(z.string().uuid().parse(req.params.id)),req.body)));
api.post('/drafts/:id/publication/refresh',async(req,res)=>{await detail(z.string().uuid().parse(req.params.id));res.json(await syncPublications(true));});
api.post('/drafts/:id/publication/:attempt/resolve',async(req,res)=>{const value=z.object({outcome:z.enum(['scheduled','not-created']),postId:z.string().max(200).optional(),confirmed:z.literal(true)}).parse(req.body);res.json(await resolvePublication(z.string().uuid().parse(req.params.id),z.string().uuid().parse(req.params.attempt),value.outcome,value.postId,value.confirmed));});
api.post('/drafts/:id/dispatch',async(req,res)=>{const d=await detail(z.string().uuid().parse(req.params.id));if(!d.output)throw new Problem(409,'Chưa có bản dựng');if(!d.output.finalized)validate(d.output.timeline,d);res.json(await dispatchApprovedVersion(d,d.output,req.body));});
api.get('/drafts/:id/rough-cut',async(req,res)=>{const d=await detail(req.params.id);const file=d.state.currentcut?.file;if(!file)throw new Problem(404,'Chưa có bản cắt');const resolved=path.resolve(file);if(!resolved.startsWith(path.resolve(storage,'exports')+path.sep)&&path.dirname(resolved)!==path.join(draftWorkspace(d.id),'render'))throw new Problem(400,'Invalid rough cut');if(req.query.candidate&&req.query.candidate!==d.state.currentcut.key)throw new Problem(409,'Bản cắt đã thay đổi');res.sendFile(resolved);});
api.get('/drafts/:id/export',async(req,res)=>{
 const d=await detail(req.params.id);
 if(!d.output)throw new Problem(404,'Không có file; video có thể đã đăng và được dọn');
 if(req.query.expectedRevision!==undefined&&z.coerce.number().int().positive().parse(req.query.expectedRevision)!==d.output.id)throw new Problem(409,'Bản dựng đã thay đổi. Hãy tải phiên bản hiện tại.');
 let file=await savedExport(d.export_path,d.output.finalized?.frames??duration(d.output.timeline),d.output.finalized);
 if(!file){
  if(backupRunning)throw new Problem(503,'Chờ sao lưu hoàn tất trước khi dựng bản xuất mới');
  file=await exportVersion(d.output,'final',undefined,{id:d.id});
  const [saved]=await db.query<import('mysql2').ResultSetHeader>(
   "UPDATE drafts SET export_path=? WHERE id=? AND output->>'$.id'=? AND published IS NULL",
   [file,d.id,String(d.output.id)]);
  if(!saved.affectedRows)throw new Problem(409,'Bản dựng đã thay đổi trong lúc xuất. Hãy tải lại bản mới nhất.');
 }
 if(req.query.inline==='1')return void res.sendFile(file);
 res.download(file,'studio-'+d.id.slice(0,8)+(d.format==='post'?'.png':'.mp4'));
});
api.get('/drafts/:id/export-status',async(req,res)=>res.json(await exportStatus(z.string().uuid().parse(req.params.id),req.query.expectedRevision===undefined?undefined:z.coerce.number().int().positive().parse(req.query.expectedRevision))));
