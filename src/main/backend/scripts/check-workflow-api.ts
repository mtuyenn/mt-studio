import assert from 'node:assert/strict';
import {mock} from 'node:test';
import express from 'express';
import path from 'node:path';
import {rm} from 'node:fs/promises';
import {db as realDB,storage,origin,port,Problem} from '../src/config/db';
const prefix='e2e_'+crypto.randomUUID().replaceAll('-','').slice(0,12)+'_';
const tables=['drafts','jobs','sources','skill'];
for(const name of tables)await realDB.query('CREATE TABLE '+prefix+name+' LIKE '+name);
const sql=(query:string)=>query.replace(/\b(drafts|jobs|sources|skill)\b/g,name=>prefix+name);
const db:any={
 query:(query:string,params?:unknown[])=>realDB.query(sql(query),params),
 getConnection:async()=>{
  const connection=await realDB.getConnection();
  return {query:(query:string,params?:unknown[])=>connection.query(sql(query),params),
   beginTransaction:()=>connection.beginTransaction(),commit:()=>connection.commit(),rollback:()=>connection.rollback(),release:()=>connection.release()};
 }
};
const rows=async<T>(query:string,args:unknown[]=[],connection:any=db):Promise<T[]>=>{
 const [result]=await connection.query(query,args);return result as T[];
};
const transaction=async<T>(work:(connection:any)=>Promise<T>)=>{
 const connection=await db.getConnection();
 try{await connection.beginTransaction();const result=await work(connection);await connection.commit();return result;}
 catch(error){await connection.rollback();throw error;}finally{connection.release();}
};
mock.module('../src/config/db.ts',{exports:{db,rows,transaction,storage,origin,port,Problem}});
const {detail}=await import('../src/models/studio');
const {assetsIn,removeUnused}=await import('../src/services/retention');
let orchestratorURL='',apiURL='',completion:Promise<void>=Promise.resolve(),modelCalls=0,holdEvidence=false;
let evidenceStarted:()=>void=()=>{};
const {jobSignal}=await import('../src/services/activity');
const sourceText='Khối lượng 2 kg';
const code='import {AbsoluteFill} from "remotion";export default function Scene(){return <AbsoluteFill style={{background:"#112233",color:"#ffffff",fontSize:90,justifyContent:"center",padding:90}}>Khối lượng 2 kg</AbsoluteFill>}';
const identity={domain:'fixture',concept:'test geometry',material:'vector',lighting:'even',layout:'center',environment:'blank',motif:'square',palette:['#112233','#ffffff'],alternatives:[{concept:'a',material:'a',layout:'a',reason:'a'},{concept:'b',material:'b',layout:'b',reason:'b'}],differenceFromRecent:'Fixture'};
const copy={angle:'Fixture',title:'Fixture',price:'',cta:'Thả tim và theo dõi Fixture',keywords:[],captions:{TikTok:sourceText,Facebook:sourceText,Threads:sourceText}};
mock.module('../src/services/integrations.ts',{exports:{
 getEcosystemConfig:async()=>({n8nUrl:orchestratorURL}),checkEcosystemStatus:async()=>({}),saveEcosystemConfig:async()=>{},dispatchApprovedVersion:async()=>{}
}});
mock.module('../src/services/agents/cli.ts',{exports:{model:'fixture-e2e',ask:async(schema:any,_guide:string,data:any)=>{
 modelCalls++;
 if(data.text){
  if(holdEvidence)await new Promise<void>((_resolve,reject)=>{
   evidenceStarted();
   const signal=jobSignal();assert.ok(signal);
   signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  });
  return schema.parse({facts:[{quote:sourceText,category:'fixture'}]});
 }
 if(data.idea)return schema.parse({duplicates:false,reason:'Fixture',storyIssues:[]});
 if(data.brief&&!data.candidateUnits&&!data.scene)return schema.parse({visualIdentity:identity,artDirection:'Fixture geometry',musicMood:'none',copy,scenes:[{sceneId:'scene-fixture',line:'',source:null,visualBrief:'Fixture',screenText:[sourceText],durationSeconds:.4,backdrop:{color:'#112233',opacity:0,blur:0,panY:0}}]});
 if(data.scene)return schema.parse({tsx:code});
 if(data.candidateUnits)return schema.parse({pass:true,conditionCoverage:[],issues:[],uncertainty:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[data.sourceUnits[0][0]],result:'supported',reason:'Fixture'}))});
 if(data.transcript)return schema.parse({craftReview:{issues:[],observations:['Fixture'],uncertainty:[]},conditionCoverage:[],issues:[],uncertainty:[],coverage:['Fixture']});
 if(data.candidateStrings)return schema.parse({issues:[]});
 throw Error('Unexpected model role '+Object.keys(data).join(','));
}}});
const {api}=await import('../src/routes/api');const {tick,recoverStalledJobs,recoverJob}=await import('../src/jobs/queue');
const app=express();app.use(express.json({limit:'12mb'}));app.use('/api',api);
app.use(((error:any,_req:any,res:any,_next:any)=>res.status(error.status||500).json({error:error.message})) as any);
const server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
apiURL='http://127.0.0.1:'+(server.address() as any).port;
const fake=express();fake.use(express.json());fake.post('/webhook/studio-generate',(req,res)=>{
 const {draftId,runId}=req.body;res.status(202).json({accepted:true});
 completion=(async()=>{for(const stage of ['evidence','creative','qa','art','media','visual','render']){
  const response=await fetch(apiURL+'/api/internal/jobs/'+draftId+'/steps/'+stage,{method:'POST',headers:{'X-Studio-Token':process.env.N8N_STUDIO_TOKEN!,'X-Studio-Run':runId}});
  if(!response.ok){const result=await response.json();throw Error(stage+': '+result.error);}
 }})();completion.catch(()=>{});
});
const orchestration=fake.listen(0,'127.0.0.1');await new Promise<void>(r=>orchestration.once('listening',r));
orchestratorURL='http://127.0.0.1:'+(orchestration.address() as any).port;
const ids:string[]=[];const assets:string[]=[];
try{
 const queued=await rows<any>("SELECT draft_id FROM jobs WHERE status='queued'");assert.equal(queued.length,0,'Do not consume another queued job in this integration test');
 const form=new FormData();form.set('format','video');form.set('channel','TikTok');form.set('channelName','Fixture');form.set('channelTopic','Fixture');form.set('text',sourceText);
 const create=await fetch(apiURL+'/api/drafts',{method:'POST',body:form});assert.equal(create.status,202);
 const {id}=await create.json();ids.push(id);
 await tick();await completion;
 let d=await detail(id);assert.equal(d.status,'done');assert.equal(d.output!.approved,0);assert.ok(d.state.cutreview.pass);assert.equal(d.state.cutreview.sourceReviewPerformed,true);
 const calls=modelCalls;
 const download=await fetch(apiURL+'/api/drafts/'+id+'/export',{headers:{Range:'bytes=0-100'}});
 assert.equal(download.status,206);assert.equal(download.headers.get('content-type'),'video/mp4');await download.arrayBuffer();assert.equal(modelCalls,calls);
 const forbidden=await fetch(apiURL+'/api/internal/jobs/'+id+'/steps/render',{method:'POST'});assert.equal(forbidden.status,401);
 const stale=await fetch(apiURL+'/api/internal/jobs/'+id+'/steps/render',{method:'POST',headers:{'X-Studio-Token':process.env.N8N_STUDIO_TOKEN!,'X-Studio-Run':crypto.randomUUID()}});assert.equal(stale.status,409);
 await db.query("UPDATE jobs SET status='failed',state=JSON_SET(state,'$.stopreason','review-needed','$.currentcut.outstanding',JSON_ARRAY(JSON_OBJECT('reason','Fixture needs review'))) WHERE draft_id=?",[id]);
 const retry=await fetch(apiURL+'/api/drafts/'+id+'/retry',{method:'POST'});assert.equal(retry.status,409);assert.equal((await detail(id)).status,'failed');assert.equal(modelCalls,calls);
 const bad=new FormData();bad.set('format','video');bad.set('channel','TikTok');bad.set('files',new Blob(['not a valid pdf'],{type:'application/pdf'}),'invalid.pdf');
 const createdBad=await fetch(apiURL+'/api/drafts',{method:'POST',body:bad});assert.equal(createdBad.status,202);
 const badId=(await createdBad.json()).id;ids.push(badId);await tick();await assert.rejects(completion,/evidence/);
 const stopped=await detail(badId);assert.equal(stopped.status,'failed');assert.match(stopped.error!,/nguồn bắt buộc/i);assert.equal(modelCalls,calls,'unreadable required source cannot consume creative model calls');
 const abortForm=new FormData();abortForm.set('format','video');abortForm.set('channel','TikTok');abortForm.set('text',sourceText);
 const abortDraft=await fetch(apiURL+'/api/drafts',{method:'POST',body:abortForm});
 const abortedId=(await abortDraft.json()).id;ids.push(abortedId);
 const abortRun=(await detail(abortedId)).state.run;
 await db.query("UPDATE jobs SET status='running',state=JSON_SET(state,'$.dispatched',?) WHERE draft_id=?",[Date.now(),abortedId]);
 const started=new Promise<void>(resolve=>evidenceStarted=resolve);holdEvidence=true;
 const client=new AbortController();
 const disconnected=fetch(apiURL+'/api/internal/jobs/'+abortedId+'/steps/evidence',{method:'POST',signal:client.signal,headers:{'X-Studio-Token':process.env.N8N_STUDIO_TOKEN!,'X-Studio-Run':abortRun}});
 await started;client.abort();await assert.rejects(disconnected);
 const deadline=Date.now()+5000;
 while((await detail(abortedId)).status==='running'&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
 const resumed=await detail(abortedId);assert.equal(resumed.status,'queued');assert.equal(resumed.state.dispatchrecoveries,1);holdEvidence=false;
 console.log('PASS disconnecting the real internal HTTP client aborts its AI work and queues one checkpoint recovery.');
 const addStalled=async()=>{
  const next=crypto.randomUUID(),nextRun=crypto.randomUUID();ids.push(next);
  await db.query("INSERT INTO drafts(id,format,channel,template) VALUES (?,'video','TikTok','auto')",[next]);
  await db.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'running',?,JSON_ARRAY())",[next,JSON.stringify({run:nextRun,dispatched:Date.now()-300000,heartbeat:Date.now()-300000})]);
  return {id:next,run:nextRun};
 };
 const lost=await addStalled();await recoverStalledJobs();assert.equal((await detail(lost.id)).status,'queued');
 await db.query("UPDATE jobs SET status='running' WHERE draft_id=?",[lost.id]);await recoverStalledJobs();assert.equal((await detail(lost.id)).status,'failed','automatic dispatch recovery must stop after one retry');
 const owned=await addStalled(),connection=await db.getConnection(),lock='studio-job-'+owned.id;
 await connection.query('SELECT GET_LOCK(?,0)',[lock]);
 try{await recoverStalledJobs();assert.equal((await detail(owned.id)).status,'running','live lock owner must not be restarted');}
 finally{await connection.query('SELECT RELEASE_LOCK(?)',[lock]);connection.release();}
 assert.equal(await recoverJob(owned.id,crypto.randomUUID()),false,'old run cannot recover a replacement');
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.heartbeat',?) WHERE draft_id=?",[Date.now(),owned.id]);
 assert.equal(await recoverJob(owned.id,owned.run,Date.now()-1000),false,'failed acknowledgement cannot overwrite an admitted step');
 await recoverStalledJobs();assert.equal((await detail(owned.id)).status,'running');
 console.log('PASS lost heartbeat recovers once; live ownership, fresh admission and run changes reject stale recovery.');
 console.log('PASS normal multipart API -> queue dispatch -> authenticated stage calls -> actual Remotion MP4 and saved download; stale/unauthorized calls rejected; exhausted review cannot loop; unreadable PDF stops before any creative call. Gemini and orchestration decisions are local fixtures.');
}finally{
 await completion.catch(()=>{});
 for(const id of ids){
  const d=await detail(id);assets.push(...assetsIn(d.state.timeline),...d.sources.flatMap(s=>s.media?[s.media]:[]),...([d.export_path,d.state.currentcut?.file].filter(Boolean) as string[]));
  await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);
  const dir=path.resolve(storage,'roughcuts',id);if(!dir.startsWith(path.resolve(storage,'roughcuts')+path.sep))throw Error('Unsafe test cleanup');await rm(dir,{recursive:true,force:true});
 }
 await removeUnused(assets);await new Promise<void>(r=>server.close(()=>r()));await new Promise<void>(r=>orchestration.close(()=>r()));for(const name of tables)await realDB.query('DROP TABLE '+prefix+name);await realDB.end();
}
