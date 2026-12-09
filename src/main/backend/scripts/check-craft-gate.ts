import {fixtureResponse,removeFixtureWorkspace} from './review-fixture';
import assert from 'node:assert/strict';import {mock} from 'node:test';
import {db,storage} from '../src/config/db';import {detail} from '../src/models/studio';import {compileScene} from '../src/services/sceneCode';
import {evidenceFileIdentity} from '../src/services/reviewEvidence';
let craftFails=true,sourceChecks=0,similarReasons=false,aestheticDup=false,expectedPriors=1,verifyPins=false;
mock.module('../src/services/agents/cli.ts',{exports:{model:'craft-gate-fixture',ask:async(schema:any,_guide:string,data:any)=>{
 if(data.transcript){
  assert.ok(data.hookEvidence.length>0&&data.hookEvidence.every((hook:any)=>data.phoneEvidence.some((s:any)=>s.frame===hook.frame&&s.cell===hook.cell&&s.photoIndex===hook.photoIndex)),'the reviewer receives the frame index that is bound in its receipt');
  if(verifyPins){
   assert.ok(data.sources.every((s:any)=>s.extracted===undefined),'send each verbatim excerpt once in its source region');
   assert.ok(data.sources.some((s:any)=>s.evidenceScope==='selected-verbatim-passages'&&s.sourceRegions.some((r:any)=>r.text==='Retained qualifier from the original source.')));
  }
  sourceChecks++;
  const prefix='Frame 5 on the first scene contains the focal heading and its visible surrounding layout. ';
  if(similarReasons){assert.equal(data.craftInput.requireIndependentBackground,true);assert.equal(data.priorStylePhotoIndices.length,expectedPriors,'distinct prior video frames survive while identical hashes collapse');}
  if(aestheticDup)return fixtureResponse(schema,data,{craftReview:{issues:[{scene:1,reason:'Heading collides with badge at frame 4'}],observations:[],uncertainty:[]},conditionCoverage:[],issues:[{scene:1,kind:'aesthetic',reason:'Heading collides with badge at frame 4'}],uncertainty:[],coverage:['Fixture source decision']});
  return fixtureResponse(schema,data,{craftReview:{issues:similarReasons?[{scene:1,reason:prefix+'The heading overlaps the foreground.'}]:craftFails?[{scene:1,reason:'Fixture material legibility failure'}]:[],observations:[],uncertainty:[]},conditionCoverage:[],issues:similarReasons?[{scene:1,kind:'facts',reason:prefix+'The displayed legal date differs from the source.'}]:[],uncertainty:[],coverage:['Fixture source decision']});
 }
 throw Error('Unexpected model role');
}}});
const {reviewCandidate,requirePassingCut,canRefreshCutReview}=await import('../src/services/roughCut');
const id=crypto.randomUUID(),run=crypto.randomUUID(),tsx='import {AbsoluteFill} from "remotion";export default function Scene(){return <AbsoluteFill style={{background:"#336699"}}/>}';
const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#336699',tracks:{visual:[{id:'v',scene:'scene-1',label:'fixture',start:0,duration:8,offset:0,tsx,code:await compileScene(tsx)}],voice:[],music:[],text:[]}};
const plan={engine:'fixture',warning:'',angle:'',caption:'',price:'',cta:'',facts:[],musicMood:'none',scenes:[{sceneId:'scene-1',line:'',source:null,tsx,screenText:[]}]};
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] art approval gate')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(plan),JSON.stringify({run,timeline})]);
 const failed=await reviewCandidate(await detail(id));
 assert.equal(failed.pass,false);assert.equal(failed.sourceReviewPerformed,true);assert.equal(sourceChecks,1);
 assert.equal(failed.issues[0].kind,'quality');assert.equal(failed.issues[0].blocking,true);
 await assert.rejects(requirePassingCut(await detail(id)),/passing independent receipt/);
 const stopped=await detail(id);stopped.state.stopreason='review-needed';
 assert.equal(await canRefreshCutReview(stopped),false,'unchanged failing evidence still requires a correction');
 const outdated={...stopped,state:{...stopped.state,cutreview:{...failed,key:'previous-review-context'},repairs:{rounds:[{number:1,status:'checked'},{number:2,status:'checked'}]}}};
 assert.equal(await canRefreshCutReview(outdated),true,'an intact cut can be independently rechecked after its review context changes');
 assert.equal(outdated.state.repairs.rounds.length,2,'refresh never resets the repair budget');
 await assert.rejects(requirePassingCut(outdated),/passing independent receipt/,'refresh eligibility cannot authorize export');
 assert.equal(await canRefreshCutReview({...outdated,state:{...outdated.state,cutreview:{...outdated.state.cutreview,encodedHash:'changed-bytes'}}}),false,'a changed artifact cannot use the review refresh path');
 assert.equal(await canRefreshCutReview({...outdated,state:{...outdated.state,stopreason:'runtime-repair-exhaustion'}}),false,'runtime failures still require repair');
 craftFails=false;
 await db.query("UPDATE jobs SET state=JSON_REMOVE(state,'$.cutreview') WHERE draft_id=?",[id]);
 const passed=await reviewCandidate(await detail(id));assert.equal(passed.pass,true);assert.equal(passed.sourceReviewPerformed,true);assert.equal(sourceChecks,2);
 await requirePassingCut(await detail(id));
 similarReasons=true;
 const picture={file:passed.shots[0].file,hash:await evidenceFileIdentity(passed.shots[0].file),draftId:'older-fixture'};
 await db.query("UPDATE jobs SET state=JSON_SET(JSON_REMOVE(state,'$.cutreview'),'$.creative',JSON_OBJECT(),'$.priorpictures',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify([picture,picture]),id]);
 const independent=await reviewCandidate(await detail(id));
 assert.equal(independent.pass,false);assert.equal(independent.issues.length,2,'distinct blockers sharing a long prefix must both survive');
 await assert.rejects(requirePassingCut(await detail(id)),/passing independent receipt/);
 expectedPriors=2;
 const secondShot=passed.shots.find((s:any)=>s.file!==picture.file)||passed.shots.at(-1)!;
 const secondPicture={file:secondShot.file,hash:await evidenceFileIdentity(secondShot.file),draftId:'older-fixture'};
 if(secondPicture.hash!==picture.hash){
  await db.query("UPDATE jobs SET state=JSON_SET(JSON_REMOVE(state,'$.cutreview'),'$.priorpictures',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify([picture,secondPicture]),id]);
  const bothPriors=await reviewCandidate(await detail(id));
  assert.equal(bothPriors.pass,false);
 }
 similarReasons=false;aestheticDup=true;
 await db.query("UPDATE jobs SET state=JSON_REMOVE(state,'$.cutreview') WHERE draft_id=?",[id]);
 const upgraded=await reviewCandidate(await detail(id));
 assert.equal(upgraded.pass,false,'a non-blocking aesthetic note must not swallow an identical craft blocker');
 assert.equal(upgraded.issues[0].kind,'quality');assert.equal(upgraded.issues[0].blocking,true);
 verifyPins=true;aestheticDup=false;
 const article=Array.from({length:200},(_,i)=>i===150?'Retained qualifier from the original source.':'Fixture selected assertion general record '+i).join('\n');
 const [inserted]=await db.query<import('mysql2').ResultSetHeader>("INSERT INTO sources(draft_id,kind,label,extracted) VALUES (?,'url','Fixture source',?)",[id,article]);
 plan.caption='Fixture selected assertion';
 await db.query("UPDATE jobs SET plan=?,state=JSON_SET(JSON_REMOVE(state,'$.cutreview'),'$.review',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(plan),JSON.stringify({coverage:[{source:inserted.insertId,claim:plan.caption,quote:'Retained qualifier from the original source.'}]}),id]);
 await reviewCandidate(await detail(id));
 console.log('PASS encoded review retains literal source evidence from prior QA even when lexical passage ranking omits it, and declares the source excerpts explicitly.');
 console.log('PASS actual rendered candidate is blocked by a material art finding; one response must include both source and craft findings; both art and source reviews are required for export. Model judgements are fixtures.');
}finally{try{await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await removeFixtureWorkspace(storage,id);}finally{await db.end();}}
