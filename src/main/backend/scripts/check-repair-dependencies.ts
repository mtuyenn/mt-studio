import {fixtureResponse,removeFixtureWorkspace} from './review-fixture';
import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import {ffmpeg,run as mediaRun} from '../src/config/media';
import {db,transaction,storage} from '../src/config/db';
import {detail} from '../src/models/studio';
import {compileScene} from '../src/services/sceneCode';
import {video,repairSceneMedia} from '../src/services/video';
import type {Plan} from '../../../shared/types';

const id=crypto.randomUUID(),run=crypto.randomUUID(),dir=await mkdtemp(path.join(storage,'runtime/dependency-test-'));
const sourceFile=path.join(storage,'uploads','l4-dependency-'+id+'.png');
const alternate=path.join(dir,'alternate.png');
await mediaRun(ffmpeg,['-y','-loglevel','error','-f','lavfi','-i','color=c=red:s=80x120','-frames:v','1',sourceFile],{windowsHide:true});
await mediaRun(ffmpeg,['-y','-loglevel','error','-f','lavfi','-i','color=c=blue:s=80x120','-frames:v','1',alternate],{windowsHide:true});
const originalSource=await readFile(sourceFile),otherPNG=await readFile(alternate);
const calls:string[]=[];let retime=false,throwDirector=true,throwQA=false,reviews=0,directedSnapshot:any,plan:Plan,sourceId:number;
const tsx=(color:string)=>`import {AbsoluteFill,useCurrentFrame} from 'remotion';export default function Scene(){const f=useCurrentFrame();return <AbsoluteFill style={{background:'${color}'}}><div style={{position:'absolute',top:200,left:80+f*4,width:160,height:160,background:'#ffffff'}}/></AbsoluteFill>}`;
const copy={angle:'geometry',title:'geometry',captions:{TikTok:'fixture caption',Facebook:'fixture caption',Threads:'fixture caption'},cta:'',price:'',keywords:[]};
mock.module('../src/services/agents/cli.ts',{exports:{model:'external-model-fixture',ask:async(schema:any,_instruction:string,data:any)=>{
 if(data.priorReview){
  assert.deepEqual(data.targets,[2]);assert.ok(data.sourcePassages.some((s:any)=>s.text==='Red square'));
  calls.push('review');return fixtureResponse(schema,data,{craftReview:{issues:[],observations:[],uncertainty:[]},issues:[],uncertainty:[],coverage:[]});
 }
 if(data.transcript){calls.push('review');return fixtureResponse(schema,data,{craftReview:{issues:[],observations:['Fixture art review'],uncertainty:[]},conditionCoverage:[],coverage:['Fixture model judgement; encoded evidence is real'],uncertainty:[],issues:reviews++===0?[{scene:2,kind:'request',reason:'Change only scene-2 outgoing Red square marker'}]:[]});}
 if(data.sceneFieldsRepair){
  calls.push('director');assert.deepEqual(data.scenes.map((s:any)=>s.sceneId),['scene-2']);
  if(throwDirector){throwDirector=false;throw Error('fixture transient director');}
  return fixtureResponse(schema,data,[{sceneId:'scene-2',fields:{visualBrief:'changed outgoing marker',...(retime?{durationSeconds:12/30}:{})}}]);
 }
 if(data.candidateUnits){calls.push('fidelity');if(throwQA){throwQA=false;throw Error('fixture transient fidelity');}return fixtureResponse(schema,data,{pass:true,issues:[],conditionCoverage:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:c.text==='Red square'?[data.sourceUnits.find((s:any)=>s[2]==='Red square')[0]]:[],result:c.text==='Red square'?'supported':'nonfactual',reason:''})),uncertainty:[]});}
 if(data.scene){calls.push('artist:'+data.index);directedSnapshot=await detail(id);assert.equal(data.index,1,'scene 3 must not repaint');return fixtureResponse(schema,data,{tsx:tsx('#997722')});}
 throw Error('Unexpected model role');
}}});
const {reviewFixture,repairFixture,repairSceneCheckpoint}=await import('./workflow-fixture');
const {repairPlan,reviewCandidate,artistInput,requirePassingCut,candidateKey}=await import('../src/services/roughCut');
const clone=<T>(value:T):T=>structuredClone(value);
async function restore(d:any){await db.query('UPDATE jobs SET plan=?,state=? WHERE draft_id=?',[JSON.stringify(d.plan),JSON.stringify(d.state),id]);}
async function rejectedWithoutMutation(d:any,operation:Parameters<typeof repairPlan>[3]='direction',sceneId?:string){const before=clone(d.state.repairs);const count=calls.length;await assert.rejects(repairPlan(d,d.state.repairs.rounds[2],d.state.repairs.rounds[2].findings,operation,sceneId),/Stale|stale/);assert.equal(calls.length,count);assert.deepEqual((await detail(id)).state.repairs,before);}
try{
 await transaction(async cx=>{await cx.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[L4 SCOPED CHECK] bound repair dependencies')",[id]);await cx.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'failed',?,JSON_ARRAY())",[id,JSON.stringify({run})]);const [r]=await cx.query<any>("INSERT INTO sources(draft_id,kind,label,media,extracted,analysis) VALUES (?,'image','scoped geometry source',?,'Red square',?)",[id,'/media/uploads/'+path.basename(sourceFile),JSON.stringify({vision:true,boxes:[]})]);sourceId=r.insertId;});
 plan={engine:'fixture',warning:'',angle:'',caption:'Red square',price:'',cta:'',facts:[{source:sourceId,quote:'Red square'}],artDirection:'shared geometry',musicMood:'none',scenes:[0,1,2].map(i=>({sceneId:'scene-'+(i+1),line:'',source:i===1?sourceId:null,durationSeconds:8/30,tsx:tsx(['#993333','#339933','#333399'][i]),visualBrief:'checked geometry',screenText:[]}))};
 let d=await detail(id);const timeline=await video(d.brand,d.channel,d.template,plan,d.sources,async()=>{});
 const longer=clone(plan);longer.scenes[1].durationSeconds=12/30;
 const retimed=await repairSceneMedia(timeline,plan,longer,d.sources,d.brand);
 assert.deepEqual(retimed.tracks.visual[0],timeline.tracks.visual[0]);
 assert.equal(retimed.tracks.visual[1].duration,12);
 assert.deepEqual(retimed.tracks.visual[2],{...timeline.tracks.visual[2],start:20});
 await db.query('UPDATE jobs SET plan=?,state=? WHERE draft_id=?',[JSON.stringify(plan),JSON.stringify({run,timeline,copy,evidence:{facts:plan.facts,omitted:[]},repairs:{version:1,rounds:[{number:1,kind:"source",status:"checked"},{number:2,kind:"source",status:"checked"}]}}),id]);
 await assert.rejects(reviewFixture(id),/fixture transient director/);const pending=await detail(id);assert.equal(pending.state.repairs.rounds.length,3);assert.equal(pending.state.repairs.rounds[2].status,'pending');
 await db.query('UPDATE jobs SET plan=? WHERE draft_id=?',[JSON.stringify({...plan,caption:'changed base plan'}),id]);await rejectedWithoutMutation(await detail(id));await restore(pending);
 await writeFile(sourceFile,otherPNG);await rejectedWithoutMutation(await detail(id));await writeFile(sourceFile,originalSource);
 const neighbor=pending.state.repairs.rounds[2].findings.shots.find((s:any)=>s.scene==='scene-3').file,neighborBytes=await readFile(neighbor);
 assert.ok(!neighborBytes.equals(originalSource),'neighbor mutation fixture must change bytes');await writeFile(neighbor,originalSource);await rejectedWithoutMutation(await detail(id));await writeFile(neighbor,neighborBytes);
 throwQA=true;await assert.rejects(reviewFixture(id),/fixture transient fidelity/);const directed=await detail(id);assert.equal(directed.state.repairs.rounds[2].status,'directed');
 const mutated=clone(directed);mutated.state.repairs.rounds[2].plan.caption='tampered proposal';await restore(mutated);await rejectedWithoutMutation(await detail(id));await restore(directed);
 await reviewFixture(id);let checked=await detail(id);const originalReview=clone(checked.state.cutreview),round=checked.state.repairs.rounds[2];assert.equal(round.status,'checked');assert.deepEqual(Object.keys(round.art),['scene-2']);
 const packet=JSON.parse(await readFile(originalReview.packet,'utf8'));assert.equal(packet.render.ranges[2].reused,true,'unaffected continuation must reuse encoded range');assert.equal(packet.render.ranges[1].reused,false);assert.equal(checked.state.timeline.tracks.visual[2].code,timeline.tracks.visual[2].code);
 for(const index of [0,2])assert.deepEqual(checked.state.timeline.tracks.visual[index],pending.state.timeline.tracks.visual[index]);
 // Replay an observed pre-commit state with the real successful artist artifact.
 const resumable=clone(directedSnapshot);resumable.state.repairs.rounds[2].art=clone(round.art);
 const badFidelity=clone(resumable);badFidelity.state.repairs.rounds[2].fidelity.pass=false;await restore(badFidelity);await rejectedWithoutMutation(await detail(id),'fidelity');await restore(resumable);
 const badArt=clone(resumable);badArt.state.repairs.rounds[2].art['scene-2'].input='stale input';await restore(badArt);await rejectedWithoutMutation(await detail(id),'scene-art','scene-2');await restore(resumable);
 const artPlan=resumable.state.repairs.rounds[2].plan,findings=resumable.state.repairs.rounds[2].findings,scene=artPlan.scenes[1];const key=(await artistInput(resumable,artPlan,scene,1,findings,null)).key;
 await writeFile(sourceFile,otherPNG);assert.notEqual((await artistInput(resumable,artPlan,scene,1,findings,null)).key,key);await writeFile(sourceFile,originalSource);
 assert.ok(!neighborBytes.equals(originalSource),'neighbor mutation fixture must change bytes');await writeFile(neighbor,originalSource);assert.notEqual((await artistInput(resumable,artPlan,scene,1,findings,null)).key,key);await writeFile(neighbor,neighborBytes);
 const otherPlan=clone(artPlan);otherPlan.scenes[0].visualBrief='changed actual other-scene packet';assert.notEqual((await artistInput(resumable,otherPlan,otherPlan.scenes[1],1,findings,null)).key,key);
 const otherBrief={...resumable,topic:'changed actual brief'};assert.notEqual((await artistInput(otherBrief,artPlan,scene,1,findings,null)).key,key);
 const reviewContextChanged=await detail(id);
 reviewContextChanged.state.designcontext={recentVisuals:[{id:'new-review-context',topic:'Independent reviewer context'}]};await restore(reviewContextChanged);
 assert.notEqual(await candidateKey(reviewContextChanged.state.timeline,reviewContextChanged),findings.key,'reviewer context must invalidate passing export approval');
 const beforeReuse=calls.filter(c=>c!=='review').length;const resume=await detail(id);await repairFixture(resume,resume.state.repairs.rounds[2],findings);await reviewFixture(id);checked=await detail(id);assert.equal(calls.filter(c=>c!=='review').length,beforeReuse,'valid cached director/QA/art must not rerun');assert.equal(checked.state.repairs.rounds.length,3);assert.equal(checked.state.repairs.rounds[2].status,'checked');
 console.log('PASS unchanged failed-cut evidence survives reviewer-only context changes for repair; final export still receives a current independent review.');
 const latest=checked.state.cutreview,reviewCalls=calls.length;await reviewCandidate(checked);assert.equal(calls.length,reviewCalls);await requirePassingCut(checked);
 const packetBytes=await readFile(latest.packet);await writeFile(latest.packet,Buffer.concat([packetBytes,Buffer.from(' ')]));await assert.rejects(requirePassingCut(checked),/Stale review evidence/);await writeFile(latest.packet,packetBytes);
 const staleScope={...checked,plan:{...checked.plan!,caption:'changed current plan'}};await assert.rejects(requirePassingCut(staleScope),/passing.*receipt/i);await requirePassingCut(checked);assert.equal(calls.length,reviewCalls);assert.equal(checked.state.repairs.rounds.length,3);
 await writeFile(path.join(dir,'dependencies.json'),JSON.stringify({calls,checks:['base plan/source/neighbor changes reject pending round','directed proposal and cached factual/art changes rejected','artist input includes source bytes, neighbor bytes, otherScenes and full brief','scene 3 was neither painted nor freshly rendered','real saved QA/art reuse consumes no additional cut repair','cached recheck validates packet bytes and current plan'],rangeReceipt:packet.render,validReceipt:latest,rounds:checked.state.repairs,fixture:'Only model decisions are fixtures; actual Remotion ranges, decoded frames, media hashes, DB ownership and persisted artifacts are exercised'},null,2));
 console.log('PASS bound pending/directed repairs, source/neighbor/artist dependencies, valid cached reuse and exact rechecks; two source repairs and one independent cut repair');
 // A later scene may move even though its local pictures are exactly the same.
 retime=true;await restore(pending);await reviewFixture(id);
 const shifted=await detail(id),shiftedReceipt=shifted.state.cutreview;
 const shiftedPacket=JSON.parse(await readFile(shiftedReceipt.packet,'utf8'));
 assert.deepEqual(shiftedPacket.targets,[2]);assert.equal(shifted.state.timeline.tracks.visual[2].start,20);
 const oldShot=pending.state.cutreview.shots.find((sample:any)=>sample.scene==='scene-3');
 assert.ok(shiftedReceipt.shots.some((sample:any)=>sample.file===oldShot.file&&sample.frame===oldShot.frame+4));
 console.log('PASS duration change moves the third scene by four frames; only scene 2 is sent to the reviewer.');
}finally{try{await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await removeFixtureWorkspace(storage,id);if(!path.resolve(dir).startsWith(path.resolve(storage,'runtime')+path.sep))throw Error('Unsafe test cleanup');
 await rm(dir,{recursive:true,force:true});await rm(sourceFile,{force:true});}finally{await db.end();}}
