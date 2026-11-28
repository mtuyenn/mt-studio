import assert from 'node:assert/strict';
import {db,transaction,storage} from '../src/config/db';
import {detail} from '../src/models/studio';
import {mock} from 'node:test';
const calls:{role:string;scenes?:string[]}[]=[];let reviews=0;
mock.module('../src/services/agents/cli.ts',{exports:{model:'external-model-fixture',ask:async(schema:any,_instructions:string,data:any)=>{
 if(data.transcript){calls.push({role:'review'});return schema.parse({craftReview:{issues:[],observations:['Fixture art review'],uncertainty:[]},conditionCoverage:[],coverage:['Scoped fixture classification; real encoded evidence supplied'],uncertainty:[],issues:reviews++===0?[{scene:1,kind:'text',reason:'Fixture repair: use blue background on edited scene'}]:[]});}
 if(data.scenes){calls.push({role:'edit',scenes:data.scenes.map((s:any)=>s.scene)});return schema.parse({summary:'Repair actual edited scene only',edits:[{scene:'manual-only',background:'#336699'}]});}
 throw Error('Unexpected generation director/artist call for chat-edit repair');
}}});
const {repairPlan,voicedReview}=await import('../src/services/roughCut');
import type {Plan,TimelineState,Version} from '../../../shared/types';
const id=crypto.randomUUID(),run=crypto.randomUUID();
const t:TimelineState={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#111522',tracks:{visual:[{id:'manual',scene:'manual-only',label:'actual edited scene',start:0,duration:8,offset:0,background:'#884422'}],voice:[],text:[],music:[]}};
const plan:Plan={engine:'fixture',warning:'',angle:'',caption:'old generation caption',price:'',cta:'',facts:[],musicMood:'none',scenes:[{sceneId:'old-generation',line:'',source:null,durationSeconds:8/30}]};
const output:Version={id:11,number:2,caption:'current revision',approved:0,created:'2026-11-27T00:00:00Z',timeline:t};
try{
 const round={number:1,kind:'rough',status:'directed',plan,fidelity:{pass:true,issues:[]},findings:{issues:[]}};
 await transaction(async cx=>{await cx.query("INSERT INTO drafts(id,format,channel,template,topic,output) VALUES (?,'video','TikTok','auto','[L4 SCOPED CHECK] chat repair ownership',?)",[id,JSON.stringify(output)]);await cx.query("INSERT INTO jobs(draft_id,status,state,plan,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify({run,timeline:t,caption:'edited caption',request:{timeline:t,caption:'edited caption',expectedRevision:11,instruction:'Only fix the edited scene'},repairs:{version:1,rounds:[round]}}),JSON.stringify(plan)]);});
 const before=await detail(id);
 await assert.rejects(repairPlan(before,before.state.repairs.rounds[0],round.findings),/chat.edit|edited timeline|generation plan/i);
 const after=await detail(id);assert.deepEqual(after.state.timeline,t);assert.equal(after.state.caption,'edited caption');assert.equal(after.output?.id,11);assert.equal(after.state.repairs.rounds.length,1);
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify({version:1,rounds:[]}),id]);
 await voicedReview(id);const repaired=await detail(id);
 assert.deepEqual(repaired.plan,plan);assert.equal(repaired.state.timeline.tracks.visual[0].scene,'manual-only');assert.equal(repaired.state.timeline.tracks.visual[0].background,'#336699');assert.equal(repaired.output?.id,11);assert.equal(repaired.state.caption,'edited caption');
 assert.deepEqual(calls.filter(c=>c.role==='edit').map(c=>c.scenes),[['manual-only']]);assert.equal(repaired.state.repairs.rounds.length,1);assert.equal(repaired.state.repairs.rounds[0].status,'checked');
 await db.query("UPDATE drafts SET output=JSON_SET(output,'$.id',12) WHERE id=?",[id]);const count=calls.length;
 await assert.rejects(voicedReview(id),/revision|changed/i);assert.equal(calls.length,count);assert.equal((await detail(id)).state.repairs.rounds.length,1);
 await import('node:fs/promises').then(fs=>fs.writeFile(storage+'/l4-voiced-pilot/rework/edit-scope.json',JSON.stringify({calls,planRetained:true,headBeforeStaleCheck:repaired.output?.id,repair:repaired.state.repairs,fixture:'Only external model decisions are fixtures; rendering, timeline edits, review evidence and revision checks are production code'},null,2)));
 console.log('PASS actual chat-edit repair retains edited timeline and generation plan; stale requested revision cannot continue');
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
