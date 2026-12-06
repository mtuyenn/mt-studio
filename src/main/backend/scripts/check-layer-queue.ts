import assert from 'node:assert/strict';
import {mock} from 'node:test';
import express from 'express';
import {db as actualDB,storage,Problem} from '../src/config/db';
import {sameLayerSnapshot,layerEditPreview,canRestoreLayerEdit} from '../../../shared/layerEdit';
import {advance} from '../../../../workflows/video-controller.mjs';
import {fixtureResponse} from './review-fixture';
const prefix='layer_'+crypto.randomUUID().replaceAll('-','').slice(0,12)+'_';
const tables=['drafts','jobs','sources','skill','draft_revisions'];
const created:string[]=[];
try{
for(const table of tables){await actualDB.query('CREATE TABLE '+prefix+table+' LIKE '+table);created.push(table);}
const sql=(q:string)=>q.replace(/\b(draft_revisions|drafts|jobs|sources|skill)\b/g,t=>prefix+t);
const db:any={query:(q:string,args?:unknown[])=>actualDB.query(sql(q),args),getConnection:async()=>{
 const cx=await actualDB.getConnection();return {query:(q:string,args?:unknown[])=>cx.query(sql(q),args),beginTransaction:()=>cx.beginTransaction(),commit:()=>cx.commit(),rollback:()=>cx.rollback(),release:()=>cx.release()};
}};
const rows=async<T>(q:string,args:unknown[]=[],cx:any=db):Promise<T[]>=>{const [r]=await cx.query(q,args);return r as T[];};
const transaction=async<T>(work:(cx:any)=>Promise<T>)=>{const cx=await db.getConnection();try{await cx.beginTransaction();const result=await work(cx);await cx.commit();return result;}catch(e){await cx.rollback();throw e;}finally{cx.release();}};
mock.module('../src/config/db.ts',{exports:{db,rows,transaction,storage,Problem,port:0,origin:'http://127.0.0.1'}});
let calls=0;
let interruptQA=false,qaCalls=0;
let failRuntime=false,runtimeChecks=0;
mock.module('../src/services/preflight.ts',{exports:{preflightScenes:async(t:any,ids:ReadonlySet<string>)=>{runtimeChecks++;assert.deepEqual([...ids],['visual']);assert.ok(t.tracks.visual.some((c:any)=>c.id==='visual'));if(failRuntime)throw Error('Fixture selected-layer runtime failure');}}});
mock.module('../src/services/agents/cli.ts',{exports:{model:'fixture-layer',ask:async(schema:any,_prompt:string,packet:any)=>{
 if(packet.candidateUnits){qaCalls++;if(interruptQA)throw Error('Fixture QA interrupted after saved proposal');return fixtureResponse(schema,packet,{pass:true,conditionCoverage:[],issues:[],uncertainty:[],checks:packet.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[packet.sourceUnits[0][0]],result:'supported',reason:'Fixture source match'}))});}
 if(packet.tsx){calls++;return schema.parse({replacements:[{search:'"blue"',replace:'"red"'}]});}
 calls++;return schema.parse({text:'Sau chỉnh sửa',size:72});
}}});
const {queueLayerEdit}=await import('../src/services/layerEditQueue');
const {detail,draftStatus}=await import('../src/models/studio');
const {driveFixtureWorkflow}=await import('./workflow-fixture');
const id=crypto.randomUUID();
const clip={id:'text',scene:'scene',label:'Tiêu đề',text:'Ban đầu',start:0,duration:60,offset:0};
const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#111522',tracks:{visual:[{...clip,id:'visual'}],text:[clip],voice:[],music:[]}};
const output={id:100,number:1,caption:'Đã lưu',timeline,approved:0,created:new Date().toISOString()};
const local=structuredClone(timeline);local.tracks.visual[0].label='Thay đổi cục bộ chưa lưu';
const request={requestId:crypto.randomUUID(),expectedRevision:100,instruction:'Sửa tiêu đề',track:'text',clip,timeline:local,caption:'Caption chưa lưu'};
const app=express();app.use(express.json());
app.post('/layer-edit',async(req,res,next)=>{try{const result=await queueLayerEdit(id,req.body);if(req.get('X-Fixture-Disconnect')){res.destroy();return;}res.status(202).json(result);}catch(e){next(e);}});
const server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
const url='http://127.0.0.1:'+(server.address() as any).port+'/layer-edit';
try{
 await db.query('INSERT INTO drafts(id,format,channel,template,output) VALUES (?,\'video\',\'TikTok\',\'auto\',?)',[id,JSON.stringify(output)]);
 await db.query("INSERT INTO jobs(draft_id,status,stage,state,events) VALUES (?,'done','Sẵn sàng',?,JSON_ARRAY())",[id,JSON.stringify({run:crypto.randomUUID(),request:{expectedRevision:99},currentcut:{key:'preserved'}})]);
 await db.query("UPDATE jobs SET status='running' WHERE draft_id=?",[id]);
 const activeBefore=await detail(id);
 await assert.rejects(queueLayerEdit(id,request),/đang xử lý/);
 const activeAfter=await detail(id);
 assert.ok(sameLayerSnapshot(activeAfter.state,activeBefore.state),'a layer request cannot alter or replace a running video job');
 await db.query("UPDATE jobs SET status='done' WHERE draft_id=?",[id]);
 await assert.rejects(fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Fixture-Disconnect':'yes'},body:JSON.stringify(request)}),'client loses the response after the request was durably queued');
 assert.equal(calls,0,'POST only queues; it never waits for AI');
 const accepted=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
 assert.equal(accepted.status,202,'resubmitting the same request recovers its job');
 assert.equal((await accepted.json()).state.layeredit.request.requestId,request.requestId);
 await assert.rejects(queueLayerEdit(id,{...request,requestId:crypto.randomUUID()}),/đang xử lý/);
 await assert.rejects(queueLayerEdit(id,{...request,instruction:'Other input'}),/nội dung khác/);
 const finished=await driveFixtureWorkflow(id);
 assert.equal((await draftStatus(id)).layerEdit,request.requestId+':done','fast jobs remain discoverable even if revision and overall status are unchanged');
 assert.equal(calls,1);assert.equal(finished.state.layeredit.status,'done');assert.equal(finished.output?.id,100,'the saved version is not overwritten by a layer preview');
 assert.equal(finished.state.currentcut.key,'preserved');
 const preview=layerEditPreview(finished.state.layeredit,100)!;
 assert.equal(preview.timeline.tracks.text[0].text,'Sau chỉnh sửa');
 assert.equal(preview.timeline.tracks.visual[0].label,'Thay đổi cục bộ chưa lưu');assert.equal(preview.caption,'Caption chưa lưu');
 assert.ok(canRestoreLayerEdit(timeline,'Đã lưu',output,finished.state.layeredit),'reload restores the persisted preview');
 assert.equal(canRestoreLayerEdit(local,'Changes since submission',output,finished.state.layeredit),false,'later edits are never silently overwritten');
 assert.equal(layerEditPreview(finished.state.layeredit,101),undefined,'a stale result never patches a newer version');
 assert.ok(Object.values(finished.state.taskactivity).every((task:any)=>task.status==='done'));
 // Crash/retry after saving the result, before acknowledging workflow completion.
 await db.query("UPDATE jobs SET status='failed',state=JSON_SET(state,'$.layeredit.status','queued') WHERE draft_id=?",[id]);
 await driveFixtureWorkflow(id);assert.equal(calls,1,'resume reuses the stored result without another model call');
 const recovered=await detail(id);assert.ok(sameLayerSnapshot(preview,layerEditPreview(recovered.state.layeredit,100)));
 const statusBefore=await draftStatus(id);
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.dispatchrun',?) WHERE draft_id=?",[crypto.randomUUID(),id]);
 const statusAfter=await draftStatus(id);assert.notEqual(statusBefore.jobRun,statusAfter.jobRun,'a retry that finishes between polls remains observable even without a version/status change');
 assert.equal(statusBefore.revision,statusAfter.revision);assert.equal(statusBefore.status,statusAfter.status);
 for(const track of ['visual','voice','music'] as const)assert.deepEqual(preview.timeline.tracks[track],local.tracks[track],'editing a text layer cannot change '+track);
 const start=advance([{json:{claimed:true,draftId:id,runId:'fixture',executionId:'fixture'}}]);
 assert.equal(start[0].json.task,'snapshot');
 await db.query("INSERT INTO sources(draft_id,kind,label,extracted) VALUES (?,'text','Fixture source','Sau chỉnh sửa')",[id]);
 const qaRequest={...request,requestId:crypto.randomUUID()};interruptQA=true;
 await queueLayerEdit(id,qaRequest);
 await assert.rejects(driveFixtureWorkflow(id),/QA interrupted/);
 const interrupted=await detail(id);assert.equal(interrupted.state.layeredit.proposal.text,'Sau chỉnh sửa');assert.equal(interrupted.state.layeredit.result,undefined);
 const proposalCalls=calls;interruptQA=false;
 const qaRecovered=await driveFixtureWorkflow(id);assert.equal(calls,proposalCalls,'an interrupted QA reuses its persisted layer proposal, not another editing-model call');assert.equal(qaCalls,2);
 assert.equal(qaRecovered.state.layeredit.result.patch.text,'Sau chỉnh sửa');
 assert.ok(qaRecovered.events.some(e=>e.message.startsWith('Đang đối chiếu nội dung lớp')));assert.ok(qaRecovered.events.some(e=>e.message.startsWith('Đang kiểm tra và lưu kết quả lớp')));
 const codeTimeline=structuredClone(local);codeTimeline.tracks.visual[0].tsx='export default function Scene(){return <div style={{color:"blue"}}/>}';
 const codeRequest={...request,requestId:crypto.randomUUID(),track:'visual',timeline:codeTimeline,clip:codeTimeline.tracks.visual[0]};
 await queueLayerEdit(id,codeRequest);failRuntime=true;
 await assert.rejects(driveFixtureWorkflow(id),/selected-layer runtime failure/);
 assert.equal((await detail(id)).state.layeredit.result,undefined,'unrunnable code is never offered as a successful preview');
 const codeCalls=calls;failRuntime=false;const codeRecovered=await driveFixtureWorkflow(id);
 assert.equal(calls,codeCalls);assert.equal(runtimeChecks,2);assert.match(codeRecovered.state.layeredit.result.patch.code,/red/);
 assert.deepEqual(codeRecovered.output!.timeline,timeline,'runtime failure and recovery never overwrite the saved version');
 console.log('PASS disconnected POST, idempotent enqueue, real workflow/DB result, task status, reload recovery, conflict protection and zero extra AI calls after checkpoint recovery.');
}finally{
 await new Promise<void>(r=>server.close(()=>r()));
}
}finally{
 try{for(const table of created.reverse())await actualDB.query('DROP TABLE '+prefix+table);}finally{await actualDB.end();}
}
