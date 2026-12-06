import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile,writeFile} from 'node:fs/promises';
import {db as actualDB,storage,origin,port,Problem} from '../src/config/db';
import {fixtureResponse,removeFixtureWorkspace} from './review-fixture';
const prefix='editreuse_'+crypto.randomUUID().replaceAll('-','').slice(0,12)+'_',tables=['drafts','jobs','sources','skill','draft_revisions'],created:string[]=[];
const sql=(q:string)=>q.replace(/\b(draft_revisions|drafts|jobs|sources|skill)\b/g,t=>prefix+t);
const db:any={query:(q:string,args?:unknown[])=>actualDB.query(sql(q),args),getConnection:async()=>{
 const cx=await actualDB.getConnection();return {query:(q:string,args?:unknown[])=>cx.query(sql(q),args),beginTransaction:()=>cx.beginTransaction(),commit:()=>cx.commit(),rollback:()=>cx.rollback(),release:()=>cx.release()};
}};
const rows=async<T>(q:string,args:unknown[]=[],cx:any=db):Promise<T[]>=>{const [r]=await cx.query(q,args);return r as T[];};
const transaction=async<T>(work:(cx:any)=>Promise<T>)=>{const cx=await db.getConnection();try{await cx.beginTransaction();const value=await work(cx);await cx.commit();return value;}catch(e){await cx.rollback();throw e;}finally{cx.release();}};
mock.module('../src/config/db.ts',{exports:{db,rows,transaction,storage,origin,port,Problem}});
let fullCalls=0,scopedCalls=0,sourceCalls=0,last:any;
mock.module('../src/services/agents/cli.ts',{exports:{model:'edit-reuse-fixture',ask:async(schema:any,_guide:string,data:any)=>{
 if(data.candidateUnits){sourceCalls++;return fixtureResponse(schema,data,{pass:true,issues:[],uncertainty:[],conditionCoverage:[],checks:data.candidateUnits.map((c:any)=>{const source=data.sourceUnits.find((r:any)=>r[2]===c.text);return {candidateId:c.id,sourceUnitIds:source?[source[0]]:[],result:source?'supported':'mismatch',reason:source?'Fixture exact source wording':'Known unsupported claim'};})});}
 last=data;if(data.priorReview)scopedCalls++;else if(data.transcript)fullCalls++;else throw Error('Unexpected model call');
 return fixtureResponse(schema,data,{readingCoverage:[],craftReview:{issues:[],observations:[],uncertainty:[]},conditionCoverage:[],issues:[],uncertainty:[],coverage:['Fixture verdict; encoded evidence is real']});
}}});
try{
for(const table of tables){await actualDB.query('CREATE TABLE '+prefix+table+' LIKE '+table);created.push(table);}
const {detail,saveVersion}=await import('../src/models/studio');
const {compileScene}=await import('../src/services/sceneCode');
const {captureEditReviewBase,initialEditScope}=await import('../src/services/editReviewBase');
const {runDispatchedTask}=await import('../src/jobs/tasks');
const {reviewCandidate,candidateKey}=await import('../src/services/roughCut');
const {scopedCut}=await import('../src/services/cutRepairScope');
const {queueTimelineEdit}=await import('../src/services/editQueue');
const id=crypto.randomUUID(),run=crypto.randomUUID();
const source=(color:string)=>`import {AbsoluteFill} from 'remotion';export default function Scene(){return <AbsoluteFill style={{background:'${color}',alignItems:'center',justifyContent:'center'}}><div style={{width:500,height:700,background:'#ffffff'}}/></AbsoluteFill>}`;
const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:[],text:[],voice:[],music:[]}};
for(let i=0;i<5;i++){const tsx=source('#223344');timeline.tracks.visual.push({id:'clip-'+i,scene:'scene-'+i,label:'Scene '+i,start:i*8,duration:8,offset:0,tsx,code:await compileScene(tsx)});}
const output={id:1,number:1,caption:'Fixture caption',timeline,approved:0,created:new Date().toISOString()};
const plan={engine:'fixture',warning:'',angle:'',caption:output.caption,price:'',cta:'',facts:[],musicMood:'none',scenes:timeline.tracks.visual.map((c:any)=>({sceneId:c.scene,line:'',screenText:[],source:null}))};
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic,output) VALUES (?,'video','TikTok','auto','[TEST] scoped edit QA reuse',?)",[id,JSON.stringify(output)]);
 await db.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(plan),JSON.stringify({run,timeline,caption:output.caption})]);
 const first=await reviewCandidate(await detail(id));assert.equal(first.pass,true);assert.equal(fullCalls,1);
 const base=captureEditReviewBase(await detail(id))!;assert.ok(base);assert.ok(base.review.mediaSnapshot);
 const knownFailure=await detail(id);knownFailure.state.editreviewbase=base;knownFailure.state.cutreview={...first,pass:false};assert.equal(captureEditReviewBase(knownFailure),undefined,'a newer failed verdict cannot be replaced by an older passing baseline');
 knownFailure.state.cutreview=first;knownFailure.state.editqa={pass:false,issues:['Known unsupported claim']};assert.equal(captureEditReviewBase(knownFailure),undefined,'a factual blocker also prevents falling back to old visual approval');
 assert.deepEqual(new Set(initialEditScope(base,timeline,output.caption,['scene-2'])!.targets),new Set(['scene-1','scene-2','scene-3']),'an unchanged requested target must still be checked against the new instruction');
 await queueTimelineEdit(await detail(id),{instruction:'Change only scene-2 color',expectedRevision:1,caption:output.caption,targetScenes:['scene-2']},timeline);
 const queued=await detail(id);assert.equal(queued.state.editreviewbase.review.receiptHash,first.receiptHash);
 const next=structuredClone(timeline);next.tracks.visual[2].tsx=source('#225544');next.tracks.visual[2].code=await compileScene(next.tracks.visual[2].tsx);
 await db.query("UPDATE jobs SET status='failed',state=JSON_SET(state,'$.timeline',CAST(? AS JSON),'$.caption',?) WHERE draft_id=?",[JSON.stringify(next),output.caption,id]);
 const reviewed=await reviewCandidate(await detail(id));assert.equal(reviewed.pass,true);assert.equal(scopedCalls,1);assert.equal(fullCalls,1);
 assert.deepEqual(new Set(last.targets),new Set([2,3,4]),'changed scene and both narrative/transition neighbors are reviewed');
 assert.equal(last.editInstruction,'Change only scene-2 color');assert.ok(!last.targets.includes(1)&&!last.targets.includes(5));
 const current=await detail(id),key=await candidateKey(next,current),manifest=JSON.parse(await readFile(reviewed.file+'.json','utf8'));
 for(const changed of [
  {...current,state:{...current.state,request:{...current.state.request,targetScenes:undefined}}},
  {...current,brand:{...current.brand,tone:'Changed customer policy'}},
  {...current,sources:[{id:999,kind:'text',label:'Changed original',extracted:'New source facts',analysis:null}]},
 ])assert.equal(await scopedCut(changed as any,next,key,reviewed.file,manifest),undefined,'unbounded requests or changed global dependencies require a full review');
 const reordered=structuredClone(next);reordered.tracks.visual.reverse();assert.equal(initialEditScope(base,reordered,output.caption,['scene-2']),undefined);
 const evidenceFile=base.review.evidence.files[0].file,bytes=await readFile(evidenceFile);
 try{await writeFile(evidenceFile,'tampered proof');assert.equal(await scopedCut(current,next,key,reviewed.file,manifest),undefined,'tampered prior evidence cannot certify unchanged scenes');}finally{await writeFile(evidenceFile,bytes);}
 const saved=await saveVersion(id,1,output.caption,next);const afterSave=await detail(id);assert.equal(afterSave.output!.id,saved.id);assert.equal(afterSave.state.editreviewbase.review.receiptHash,reviewed.receiptHash,'manual save retains source-bound visual proof for later edits');
 assert.equal((await detail(id)).sources.length,0);
 await db.query("INSERT INTO sources(draft_id,kind,label,extracted) VALUES (?,'url','Fixture source','Fixture caption\nFixture caption revised\nFixture caption revised again')",[id]);
 const request={instruction:'Fixture caption source edit',expectedRevision:saved.id,caption:output.caption};
 await queueTimelineEdit(await detail(id),request,next);
 const dispatch=crypto.randomUUID();
 await db.query("UPDATE jobs SET status='running',state=JSON_SET(state,'$.dispatchrun',?,'$.timeline',CAST(? AS JSON),'$.caption','Fixture caption revised') WHERE draft_id=?",[dispatch,JSON.stringify(next),id]);
 assert.equal((await runDispatchedTask(id,'edit.source-review',dispatch,{requestId:'first-source-review'})).result.pass,true);assert.equal(sourceCalls,1);
 const graphic=structuredClone(next);graphic.tracks.visual[2].background='#445566';await db.query("UPDATE jobs SET state=JSON_SET(state,'$.timeline',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(graphic),id]);
 const again=await runDispatchedTask(id,'edit.source-review',dispatch,{requestId:'source-review-after-visual-repair'});assert.equal(again.result.reused,true);assert.equal(sourceCalls,1,'a visual repair must not rebill unchanged narration/caption QA');
 const proof=(await detail(id)).state.editqacache;
 await db.query("UPDATE jobs SET status='failed' WHERE draft_id=?",[id]);const savedAgain=await saveVersion(id,saved.id,'Fixture caption revised',graphic);
 assert.equal((await detail(id)).state.editqacache.hash,proof.hash,'manual save retains valid factual proof');
 await queueTimelineEdit(await detail(id),{...request,expectedRevision:savedAgain.id,caption:'Fixture caption revised'},graphic);
 assert.equal((await detail(id)).state.request.priorSourceReview.hash,proof.hash,'the next edit receives the sealed proof, not an unbound pass flag');
 const badDispatch=crypto.randomUUID();await db.query("UPDATE jobs SET status='running',state=JSON_SET(state,'$.dispatchrun',?,'$.timeline',CAST(? AS JSON),'$.caption','Unsupported claim') WHERE draft_id=?",[badDispatch,JSON.stringify(graphic),id]);
 assert.equal((await runDispatchedTask(id,'edit.source-review',badDispatch,{requestId:'known-bad-caption'})).result.pass,false);
 await db.query("UPDATE jobs SET status='failed' WHERE draft_id=?",[id]);const badSaved=await saveVersion(id,savedAgain.id,'Unsupported claim',graphic);
 await queueTimelineEdit(await detail(id),{...request,expectedRevision:badSaved.id,caption:'Unsupported claim'},graphic);
 const retryDispatch=crypto.randomUUID();await db.query("UPDATE jobs SET status='running',state=JSON_SET(state,'$.dispatchrun',?,'$.timeline',CAST(? AS JSON),'$.caption','Unsupported claim') WHERE draft_id=?",[retryDispatch,JSON.stringify(graphic),id]);
 const beforeRetry=sourceCalls;const blocked=await runDispatchedTask(id,'edit.source-review',retryDispatch,{requestId:'unchanged-known-bad-caption'});
 assert.equal(blocked.result.pass,false,'unchanged wording cannot bypass a known failed factual review');assert.equal(blocked.result.reused,true);assert.equal(sourceCalls,beforeRetry,'known failure is retained without charging another review');
 console.log('PASS actual encoded MP4 review reuse: only a changed scene and its two neighbors are rechecked, unchanged proof is carried, new edit intent is supplied, manual save preserves proof, and changed sources/policy, unbounded scope, reordered scenes and tampered evidence fall back safely. AI verdicts are fixtures.');
}finally{
 await db.query('DELETE FROM draft_revisions WHERE draft_id=?',[id]);await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await removeFixtureWorkspace(storage,id);
}
}finally{try{for(const table of created.reverse())await actualDB.query('DROP TABLE '+prefix+table);}finally{await actualDB.end();}}
