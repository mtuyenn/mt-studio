import assert from 'node:assert/strict';import {mock} from 'node:test';
import {db} from '../src/config/db';import {detail} from '../src/models/studio';import {compileScene} from '../src/services/sceneCode';
let craftFails=true,sourceChecks=0;
mock.module('../src/services/agents/cli.ts',{exports:{model:'craft-gate-fixture',ask:async(schema:any,_guide:string,data:any)=>{
 if(data.transcript){sourceChecks++;return schema.parse({craftReview:{issues:craftFails?[{scene:1,reason:'Fixture material legibility failure'}]:[],observations:[],uncertainty:[]},conditionCoverage:[],issues:[],uncertainty:[],coverage:['Fixture source decision']});}
 throw Error('Unexpected model role');
}}});
const {reviewCandidate,requirePassingCut}=await import('../src/services/roughCut');
const id=crypto.randomUUID(),run=crypto.randomUUID(),tsx='import {AbsoluteFill} from "remotion";export default function Scene(){return <AbsoluteFill style={{background:"#112233"}}/>}';
const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:[{id:'v',scene:'scene-1',label:'fixture',start:0,duration:8,offset:0,tsx,code:await compileScene(tsx)}],voice:[],music:[],text:[]}};
const plan={engine:'fixture',warning:'',angle:'',caption:'',price:'',cta:'',facts:[],musicMood:'none',scenes:[{sceneId:'scene-1',line:'',source:null,tsx,screenText:[]}]};
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] art approval gate')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(plan),JSON.stringify({run,timeline})]);
 const failed=await reviewCandidate(await detail(id));
 assert.equal(failed.pass,false);assert.equal(failed.sourceReviewPerformed,true);assert.equal(sourceChecks,1);
 assert.equal(failed.issues[0].kind,'quality');assert.equal(failed.issues[0].blocking,true);
 await assert.rejects(requirePassingCut(await detail(id)),/passing independent receipt/);
 craftFails=false;
 await db.query("UPDATE jobs SET state=JSON_REMOVE(state,'$.cutreview') WHERE draft_id=?",[id]);
 const passed=await reviewCandidate(await detail(id));assert.equal(passed.pass,true);assert.equal(passed.sourceReviewPerformed,true);assert.equal(sourceChecks,2);
 await requirePassingCut(await detail(id));
 console.log('PASS actual rendered candidate is blocked by a material art finding; one response must include both source and craft findings; both art and source reviews are required for export. Model judgements are fixtures.');
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
