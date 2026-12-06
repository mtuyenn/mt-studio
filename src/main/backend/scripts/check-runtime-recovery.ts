import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {transform} from 'esbuild';
import {db} from '../src/config/db';
import {detail} from '../src/models/studio';
let calls=0,audits=0,patchMode='valid';
mock.module('../src/services/agents/cli.ts',{exports:{model:'fixture-runtime',ask:async(schema:any)=>{
 calls++;
 return schema.parse({replacements:[{search:patchMode==='valid'?'from="bottom"':'missing source',replace:'from={0}'}]});
}}});
mock.module('../src/services/sceneContent.ts',{exports:{
 checkSceneContent:async()=>{if(++audits===1)throw Error('audit interrupted');return {pass:true,issues:[]}},
 contentKey:()=>'',sceneWords:()=>[],sceneContentContext:()=>undefined
}});
const {repairRenderFailure}=await import('../src/services/roughCut');
const {RangeRenderError}=await import('../src/services/renderRanges');
const {hasRuntimeRecovery}=await import('../src/services/pipelineInputs');
const id=crypto.randomUUID(),run=crypto.randomUUID();
const source='import {Reveal} from "@studio/video";export default function Scene(){return <Reveal from="bottom">Approved</Reveal>}';
const scene={sceneId:'scene-1',source:null,line:'',screenText:['Approved'],tsx:source};
const timeline={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#000000',tracks:{visual:[{id:'v',scene:'scene-1',label:'approved',start:0,duration:8,offset:0,tsx:source,code:(await transform(source,{loader:'tsx',jsx:'automatic',format:'cjs'})).code}],voice:[],music:[],text:[]}};
const plan={engine:'fixture',warning:'',angle:'',caption:'',price:'',cta:'',facts:[],musicMood:'none',scenes:[scene]};
const initial={run,timeline,stepkeys:{}};
const error=new RangeRenderError(['scene-1'],0,0,Error('inputRange must contain only numbers'));
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] runtime repair recovery')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(plan),JSON.stringify(initial)]);
 await repairRenderFailure(await detail(id),error,'propose');
 await assert.rejects(repairRenderFailure(await detail(id),error,'audit'),/audit interrupted/);
 let d=await detail(id);assert.equal(d.state.renderrepairs[0].status,'proposed');assert.equal(calls,1);
 const staleSource={...d,sources:[{id:99,kind:'text',label:'new',extracted:'Changed source'}]};
 assert.equal(await hasRuntimeRecovery(d),true);assert.equal(await hasRuntimeRecovery(staleSource),false);
 assert.equal(await hasRuntimeRecovery({...d,brand:{...d.brand,voice:'changed'}}),false);
 await repairRenderFailure(d,error,'audit');
 await repairRenderFailure(await detail(id),error,'apply');
 d=await detail(id);
 assert.equal(calls,1,'saved patch must be used after interrupted audit');
 assert.equal(d.state.renderrepairs[0].status,'applied');assert.ok(d.state.timeline.tracks.visual[0].tsx.includes('from={0}'));
 assert.equal(await hasRuntimeRecovery(d),true);
 await db.query('UPDATE jobs SET plan=?,state=? WHERE draft_id=?',[JSON.stringify(plan),JSON.stringify(initial),id]);
 patchMode='invalid';
 await repairRenderFailure(await detail(id),error,'propose');
 await repairRenderFailure(await detail(id),error,'audit');
 await repairRenderFailure(await detail(id),error,'propose');
 await repairRenderFailure(await detail(id),error,'audit');
 await assert.rejects(repairRenderFailure(await detail(id),error,'propose'),/sau hai lượt/);
 d=await detail(id);assert.equal(d.state.renderrepairs.length,2);assert.ok(d.state.renderrepairs.every(a=>a.status==='rejected'));assert.deepEqual(d.state.timeline,timeline);
 console.log('PASS DB repair proposal survives interrupted audit without another AI call; changed source/voice invalidate recovery; invalid patches retain original timeline and stop at two attempts. AI decisions are fixtures.');
}finally{
 await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();
}
