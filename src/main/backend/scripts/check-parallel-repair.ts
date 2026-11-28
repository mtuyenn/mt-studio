import assert from 'node:assert/strict';import {mock} from 'node:test';
import {db} from '../src/config/db';import {detail} from '../src/models/studio';import {compileScene} from '../src/services/sceneCode';import {fingerprint} from '../src/services/artifacts';
let active=0,maxActive=0,entered=0,fail=true,sourceCalls=0;const painted:number[]=[];let unblock:()=>void;
const barrier=new Promise<void>(resolve=>{unblock=resolve});
const tsx=(color:string)=>'import {AbsoluteFill} from "remotion";export default function Scene(){return <AbsoluteFill style={{background:"'+color+'"}}/>}';
const copy={captions:{TikTok:'Fixture',Facebook:'Fixture',Threads:'Fixture'},angle:'Fixture',title:'Fixture',keywords:[],price:'',cta:''};
mock.module('../src/services/agents/cli.ts',{exports:{model:'parallel-repair-fixture',ask:async(schema:any,_guide:string,data:any)=>{
 if(data.transcript)return schema.parse({craftReview:{issues:[],observations:[],uncertainty:[]},conditionCoverage:[],issues:[],uncertainty:[],coverage:[]});
 if(data.current)return schema.parse({artDirection:'changed global style',musicMood:'none',copy,scenes:data.current.scenes});
 if(data.candidateUnits){sourceCalls++;return schema.parse({pass:true,issues:[],uncertainty:[],conditionCoverage:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[],result:'nonfactual',reason:'Fixture'}))});}
 if(data.scene){
  const i=data.index;painted.push(i);active++;maxActive=Math.max(maxActive,active);
  if(++entered>=3)unblock!();
  try{
   if(painted.length<=3)await Promise.race([barrier,new Promise((_,reject)=>setTimeout(()=>reject(Error('independent scenes were serialized')),2500))]);
   if(i===1&&fail){fail=false;throw Error('fixture transient artist');}
   return schema.parse({tsx:tsx(['#883322','#338822','#223388'][i])});
  }finally{active--;}
 }
 throw Error('Unexpected model role');
}}});
const {QACriticAgent,sourceReviewInput}=await import('../src/services/agents/QACriticAgent');
const {briefFor}=await import('../src/services/agents/index');
const {reviewCandidate,repairBinding,repairPlan}=await import('../src/services/roughCut');
const id=crypto.randomUUID(),run=crypto.randomUUID();
const scenes=await Promise.all([0,1,2].map(async i=>({sceneId:'scene-'+i,line:'',source:null,tsx:tsx('#112233'),visualBrief:'fixture',screenText:[]})));
const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:await Promise.all(scenes.map(async(s,i)=>({id:'v'+i,scene:s.sceneId,start:i*8,duration:8,offset:0,label:'Fixture',tsx:s.tsx,code:await compileScene(s.tsx)}))),voice:[],music:[],text:[]}};
const plan={engine:'fixture',warning:'',angle:'',caption:'Fixture',price:'',cta:'',facts:[],artDirection:'initial global style',musicMood:'none',scenes};
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] parallel scene repair')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(plan),JSON.stringify({run,timeline,copy})]);
 let d=await detail(id);
 const qa=await QACriticAgent({...briefFor(d),sources:d.sources},copy,plan,[]);
 const input=await sourceReviewInput({...briefFor(d),sources:d.sources},copy,plan,[]);
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.review',CAST(? AS JSON),'$.reviewinput',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(qa),JSON.stringify({input,hash:fingerprint(qa)}),id]);
 d=await detail(id);const review=await reviewCandidate(d);d=await detail(id);
 const round={number:1,kind:'rough',status:'pending',mode:'generation',input:review.key,binding:await repairBinding(d,review),findings:review};
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify({version:1,rounds:[round]}),id]);
 d=await detail(id);await assert.rejects(repairPlan(d,d.state.repairs.rounds[0],review),/fixture transient artist/);
 d=await detail(id);assert.equal(maxActive,3);assert.deepEqual(Object.keys(d.state.repairs.rounds[0].art).sort(),['scene-0','scene-2']);
 assert.equal(fingerprint(d.state.timeline),fingerprint(timeline),'failed concurrent repair cannot partially replace assembled timeline');
 await repairPlan(d,d.state.repairs.rounds[0],review);d=await detail(id);
 assert.equal(d.state.repairs.rounds[0].status,'assembled');assert.equal(sourceCalls,1,'art-only repair must reuse the unchanged source review');
 assert.equal(painted.filter(i=>i===0).length,1);assert.equal(painted.filter(i=>i===2).length,1);assert.equal(painted.filter(i=>i===1).length,2);
 console.log('PASS three independent scene artists run concurrently; both successful checkpoints survive one failure; retry paints only failed scene; assembly commits after all pass. Model responses are fixtures, DB/Remotion artifacts are real.');
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
