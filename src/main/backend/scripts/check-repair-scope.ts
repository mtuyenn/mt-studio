import {fixtureResponse,removeFixtureWorkspace} from './review-fixture';
import assert from 'node:assert/strict';
import {db,transaction,storage} from '../src/config/db';
import {fileIdentity} from '../src/services/artifacts';
import {removeUnused} from '../src/services/retention';
import {detail} from '../src/models/studio';
import {mock} from 'node:test';
const calls:{role:string;scenes?:string[]}[]=[];let reviews=0;
mock.module('../src/services/agents/cli.ts',{exports:{model:'external-model-fixture',ask:async(schema:any,_instructions:string,data:any)=>{
 if(data.priorReview){
  assert.deepEqual(data.targets,data.caption?[]:[1]);assert.ok(data.stills.every((s:any)=>s.scene==='manual-only'));
  if(data.caption){assert.equal(data.stills.length,0);assert.ok(data.sourcePassages.some((s:any)=>s.text.includes('30/6/2028')));}
  calls.push({role:'review'});return fixtureResponse(schema,data,{craftReview:{issues:[],observations:[],uncertainty:[]},issues:[],uncertainty:[],coverage:[]});
 }
 if(data.transcript){calls.push({role:'review'});return fixtureResponse(schema,data,{craftReview:{issues:[],observations:['Fixture art review'],uncertainty:[]},conditionCoverage:[],coverage:['Scoped fixture classification; real encoded evidence supplied'],uncertainty:[],issues:reviews++===0?[{scene:1,kind:'text',reason:'Fixture repair: use blue background on edited scene'}]:[]});}
 if(data.captionRepair){calls.push({role:'caption'});assert.ok(data.findings.every((issue:any)=>issue.scope==='caption'));return fixtureResponse(schema,data,{caption:'Đến hết ngày 30/6/2028'});}
 if(data.candidateUnits)return fixtureResponse(schema,data,{pass:true,issues:[],conditionCoverage:[],uncertainty:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[1],result:'supported',reason:''}))});
 if(data.scenes){
  calls.push({role:'edit',scenes:data.scenes.map((s:any)=>s.scene)});
  const edits=[{scene:'manual-only',background:'#336699'}];
  for(const extra of [{caption:'unrequested'},{musicVolume:0},{sceneOrder:['manual-only','untouched']}])
   assert.equal(schema.safeParse({summary:'bad',edits,...extra}).success,false);
  assert.equal(schema.safeParse({summary:'bad',edits:[...edits,{scene:'untouched',background:'#000000'}]}).success,false);
  return fixtureResponse(schema,data,{summary:'Repair actual edited scene only',edits});
 }
 throw Error('Unexpected generation director/artist call for chat-edit repair');
}}});
const {reviewFixture,repairFixture,repairSceneCheckpoint}=await import('./workflow-fixture');
const {repairPlan,reviewCandidate,reviewedRender}=await import('../src/services/roughCut');
const {exportVersion}=await import('../src/services/render');
import type {Plan,TimelineState,Version} from '../../../shared/types';
const id=crypto.randomUUID(),run=crypto.randomUUID();
const t:TimelineState={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#111522',tracks:{visual:[{id:'manual',scene:'manual-only',label:'actual edited scene',start:0,duration:8,offset:0,background:'#884422'}],voice:[],text:[],music:[]}};
t.tracks.visual.push({...t.tracks.visual[0],id:'keep',scene:'untouched',start:8});
const plan:Plan={engine:'fixture',warning:'',angle:'',caption:'old generation caption',price:'',cta:'',facts:[],musicMood:'none',scenes:[{sceneId:'old-generation',line:'',source:null,durationSeconds:8/30}]};
const output:Version={id:11,number:2,caption:'current revision',approved:0,created:'2026-11-27T00:00:00Z',timeline:t};
let exported:string|undefined;
try{
 const round={number:1,kind:'rough',status:'directed',plan,fidelity:{pass:true,issues:[]},findings:{issues:[]}};
 await transaction(async cx=>{await cx.query("INSERT INTO drafts(id,format,channel,template,topic,output) VALUES (?,'video','TikTok','auto','[L4 SCOPED CHECK] chat repair ownership',?)",[id,JSON.stringify(output)]);await cx.query("INSERT INTO jobs(draft_id,status,state,plan,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify({run,timeline:t,caption:'edited caption',request:{timeline:t,caption:'edited caption',expectedRevision:11,instruction:'Only fix the edited scene'},repairs:{version:1,rounds:[round]}}),JSON.stringify(plan)]);});
 const before=await detail(id);
 await assert.rejects(repairPlan(before,before.state.repairs.rounds[0],round.findings,'direction'),/chat.edit|edited timeline|generation plan/i);
 const after=await detail(id);assert.deepEqual(after.state.timeline,t);assert.equal(after.state.caption,'edited caption');assert.equal(after.output?.id,11);assert.equal(after.state.repairs.rounds.length,1);
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify({version:1,rounds:[]}),id]);
 await reviewFixture(id);const repaired=await detail(id);
 assert.deepEqual(repaired.state.timeline.tracks.visual[1],t.tracks.visual[1]);
 assert.deepEqual(repaired.plan,plan);assert.equal(repaired.state.timeline.tracks.visual[0].scene,'manual-only');assert.equal(repaired.state.timeline.tracks.visual[0].background,'#336699');assert.equal(repaired.output?.id,11);assert.equal(repaired.state.caption,'edited caption');
 assert.deepEqual(calls.filter(c=>c.role==='edit').map(c=>c.scenes),[['manual-only']]);assert.equal(repaired.state.repairs.rounds.length,1);assert.equal(repaired.state.repairs.rounds[0].status,'checked');
 const imageRevision={...repaired,state:{...repaired.state,request:{...repaired.state.request,imageScenes:['manual-only']}}};
 const verified=await reviewCandidate(imageRevision,{publish:false});
 const final=await exportVersion({...output,timeline:imageRevision.state.timeline},'final',reviewedRender(verified),{id});
 exported=final;
 assert.equal(await fileIdentity(final),verified.encodedHash,'export must retain the exact full-quality MP4 bytes reviewed for image edits');
 assert.equal(verified.pass,true);
 console.log('PASS image edit QA and export use the same encoded full-quality file.');
 await db.query("INSERT INTO sources(draft_id,kind,label,extracted) VALUES (?,'text','Fixture deadline','Đến hết ngày 30/6/2028')",[id]);
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.caption','Trước ngày 30/6/2028','$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify({version:1,rounds:[]}),id]);
 await reviewFixture(id);
 const captionFixed=await detail(id);
 assert.equal(captionFixed.state.caption,'Đến hết ngày 30/6/2028');
 assert.deepEqual(captionFixed.state.timeline,repaired.state.timeline);
 assert.equal(captionFixed.state.cutreview.file,repaired.state.cutreview.file);
 assert.equal(calls.filter(call=>call.role==='caption').length,1);
 assert.equal(calls.filter(call=>call.role==='edit').length,1);
 console.log('PASS caption-only factual rejection corrects only the caption and reuses the same encoded MP4.');
 await db.query("UPDATE drafts SET output=JSON_SET(output,'$.id',12) WHERE id=?",[id]);const count=calls.length;
 await assert.rejects(reviewFixture(id),/revision|changed/i);assert.equal(calls.length,count);assert.equal((await detail(id)).state.repairs.rounds.length,1);
 console.log('PASS actual chat-edit repair retains edited timeline and generation plan; stale requested revision cannot continue');
}finally{try{await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await removeFixtureWorkspace(storage,id);if(exported)await removeUnused([exported]);}finally{await db.end();}}
