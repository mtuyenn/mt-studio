import {fixtureResponse,removeFixtureWorkspace} from './review-fixture';
import assert from 'node:assert/strict';import {mock} from 'node:test';
import {readFile} from 'node:fs/promises';
import {db,storage} from '../src/config/db';import {detail} from '../src/models/studio';import {compileScene} from '../src/services/sceneCode';import {fingerprint} from '../src/services/artifacts';
let active=0,maxActive=0,entered=0,fail=true,sourceCalls=0,localReview=false,scopedCalls=0,patchCalls=0,directorCalls=0;
let sourceRepairScenario=false,sourceRepairCalls=0,exhaustSource=false;
const painted:number[]=[];let unblock:()=>void;
const barrier=new Promise<void>(resolve=>{unblock=resolve});
const tsx=(color:string,stateful=false)=>
 (stateful?'import {useState} from "react";':'')+'import {AbsoluteFill} from "remotion";export default function Scene(){'+
 (stateful?'const [background]=useState("'+color+'");':'const background="'+color+'";')+'return <AbsoluteFill style={{background}}/>}';
const copy={captions:{TikTok:'Fixture',Facebook:'Fixture',Threads:'Fixture'},angle:'Fixture',title:'Fixture',keywords:[],price:'',cta:''};
let interruptRecheck=true;
mock.module('../src/services/agents/cli.ts',{exports:{model:'parallel-repair-fixture',ask:async(schema:any,_guide:string,data:any,photos?:string[],docs?:string[])=>{
 if(data.sourceWordingRepair){
  sourceRepairCalls++;assert.equal(data.copy.captions.TikTok.startsWith('wrong title'),true);
  assert.deepEqual(data.scenes,[]);assert.ok(data.sources.some((p:any)=>p.text==='correct title'));
  return fixtureResponse(schema,data,{copy:{captions:{TikTok:exhaustSource?'wrong title '+sourceRepairCalls:'correct title'}},scenes:[]});
 }
 if(data.captionRepair){assert.ok(data.sources.some((p:any)=>p.text.includes('correct title')));assert.ok(!JSON.stringify(data).includes('unrelated appendix'));return fixtureResponse(schema,data,{caption:'correct title'});}
 if(data.priorReview){scopedCalls++;assert.equal(data.caption,'correct title');assert.ok(data.sourcePassages.some((p:any)=>p.text.includes('correct title')));assert.ok(data.stills.every((f:any)=>f.scene==='scene-1'));assert.ok(data.motionStrips.every((strip:any)=>strip.scene==='scene-1'));assert.ok(!JSON.stringify(data).includes('unrelated appendix'));assert.deepEqual(data.targets,[2]);assert.equal(data.transcript,undefined);assert.ok(photos?.length);assert.equal(docs,undefined);if(interruptRecheck){interruptRecheck=false;throw Error('fixture interrupted recheck');}return fixtureResponse(schema,data,{craftReview:{issues:[],observations:[],uncertainty:[]},issues:[],uncertainty:[],coverage:[]});}
 if(data.transcript)return fixtureResponse(schema,data,{craftReview:{issues:[],observations:[],uncertainty:[]},conditionCoverage:[],issues:sourceRepairScenario?[{scene:1,scope:'whole-cut',kind:'request',reason:'Fixture requested wording revision'}]:localReview?[{scene:2,kind:'render',reason:'Insufficient contrast at frame 10'},{scene:1,scope:'caption',kind:'facts',reason:'Use the correct title in the caption'}]:[],uncertainty:[],coverage:[]});
 if(data.current){directorCalls++;return fixtureResponse(schema,data,{artDirection:sourceRepairScenario?data.current.artDirection:'changed global style',musicMood:'none',copy:sourceRepairScenario?{...copy,captions:{...copy.captions,TikTok:'wrong title initial'}}:copy,scenes:data.current.scenes});}
 if(data.wordingErrors){
  assert.ok(data.findings.some((i:any)=>i.kind==='render'));
  assert.ok(data.approved);assert.ok(photos?.length);
  return fixtureResponse(schema,data,{replacements:[{search:'>Unauthorized 77%</AbsoluteFill>',replace:'/>'}]});
 }
 if(data.candidateStrings)return fixtureResponse(schema,data,{issues:['Unauthorized 77%']});
 if(data.scenePatch){
  patchCalls++;assert.equal(data.scene,'scene-1');assert.ok(data.frames.length);
  const edits=[{search:'#338822',replace:'#224466'},{search:'}}/>',replace:'}}>Unauthorized 77%</AbsoluteFill>'}];
  return fixtureResponse(schema,data,{replacements:[...edits,{search:'return <AbsoluteFill',replace:'void document.title;return <AbsoluteFill'}],frameOnlyAlternative:edits});
 }
 if(data.candidateUnits){
  sourceCalls++;
  if(sourceRepairScenario){
   if(data.reviewMode==='scoped-claims')assert.ok(!data.candidateUnits.some((c:any)=>c.text==='Fixture caption reference'),'unchanged supported wording must reuse its check');
   return fixtureResponse(schema,data,{pass:!data.candidateUnits.some((c:any)=>c.text.startsWith('wrong title')),issues:[],uncertainty:[],conditionCoverage:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:c.text.startsWith('wrong title')?[]:[data.sourceUnits.find((s:any)=>s[2]===c.text)[0]],result:c.text.startsWith('wrong title')?'mismatch':'supported',reason:c.text.startsWith('wrong title')?'Use correct title':'Fixture source support'}))});
  }
  if(localReview){assert.ok(data.candidateUnits.some((u:any)=>u.text==='correct title'));assert.ok(!JSON.stringify(data.sourceUnits).includes('unrelated appendix'));}
  return fixtureResponse(schema,data,{pass:true,issues:[],uncertainty:[],conditionCoverage:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[],result:'nonfactual',reason:'Fixture'}))});
 }
 if(data.scene){
  const i=data.index;painted.push(i);active++;maxActive=Math.max(maxActive,active);
  if(++entered>=3)unblock!();
  try{
   if(painted.length<=3)await Promise.race([barrier,new Promise((_,reject)=>setTimeout(()=>reject(Error('independent scenes were serialized')),2500))]);
   if(i===1&&fail){fail=false;throw Error('fixture transient artist');}
   return fixtureResponse(schema,data,{tsx:tsx(['#883322','#338822','#223388'][i],i===0)});
  }finally{active--;}
 }
 throw Error('Unexpected model role');
}}});
const {reviewFixture,repairFixture,repairSceneCheckpoint}=await import('./workflow-fixture');
const {QACriticAgent,sourceReviewInput}=await import('../src/services/agents/QACriticAgent');
const {briefFor}=await import('../src/services/agents/index');
const {reviewCandidate,repairBinding,repairPlan,expandSceneFindings,validFindingLocations}=await import('../src/services/roughCut');
const id=crypto.randomUUID(),run=crypto.randomUUID();
const scenes=await Promise.all([0,1,2].map(async i=>({sceneId:'scene-'+i,line:'',source:null,tsx:tsx('#335577'),visualBrief:'fixture',screenText:[]})));
const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#335577',tracks:{visual:await Promise.all(scenes.map(async(s,i)=>({id:'v'+i,scene:s.sceneId,start:i*8,duration:8,offset:0,label:'Fixture',tsx:s.tsx,code:await compileScene(s.tsx)}))),voice:[],music:[],text:[]}};
const plan={engine:'fixture',warning:'',angle:'',caption:'Fixture',price:'',cta:'',facts:[],artDirection:'initial global style',musicMood:'none',scenes};
const repeated=[{scene:1,kind:'text',reason:'Broken spacing; scene 3 shows the correct example.',alsoAffected:[{scene:2,frame:10,reason:'Padding splits the identifier here too.'}]}];
assert.ok(validFindingLocations(repeated,timeline.tracks.visual));
assert.deepEqual(expandSceneFindings(repeated,timeline.tracks.visual,[]).map(i=>i.scene),[1,2]);
const prose=[{scene:1,reason:'A_B.pdf has gaps. Lỗi tương tự cũng xuất hiện ở hàng kết quả trong Cảnh 2 (photo-9.png frame 10; photo-2.png frame 13), khác với Cảnh 3 (frame 20).'}];
assert.deepEqual(expandSceneFindings(prose,timeline.tracks.visual,[{scene:'scene-1',frame:10},{scene:'scene-2',frame:20}]).map(i=>i.scene),[1,2]);
assert.deepEqual(expandSceneFindings(prose,timeline.tracks.visual,[{scene:'scene-2',frame:10}]).map(i=>i.scene),[1]);
assert.equal(validFindingLocations(repeated,timeline.tracks.visual,new Set([1])),false);
assert.equal(validFindingLocations([{...repeated[0],alsoAffected:[{scene:2,frame:22,reason:'wrong slot'}]}],timeline.tracks.visual),false);
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] parallel scene repair')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(plan),JSON.stringify({run,timeline,copy})]);
 const article=['correct title','Fixture caption reference',...Array.from({length:1000},(_,i)=>'Record '+i+' agriculture commodity bulletin.'),'unrelated appendix'].join('\n');
 await db.query("INSERT INTO sources(draft_id,kind,label,extracted) VALUES (?,'url','fixture article',?)",[id,article]);
 let d=await detail(id);
 const qa=await QACriticAgent({...briefFor(d),sources:d.sources},copy,plan,[]);
 const input=await sourceReviewInput({...briefFor(d),sources:d.sources},copy,plan,[]);
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.review',CAST(? AS JSON),'$.reviewinput',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(qa),JSON.stringify({input,hash:fingerprint(qa)}),id]);
 d=await detail(id);const review=await reviewCandidate(d);d=await detail(id);
 const round={number:1,kind:'rough',status:'pending',mode:'generation',input:review.key,binding:await repairBinding(d,review),findings:review};
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify({version:1,rounds:[round]}),id]);
 d=await detail(id);await assert.rejects(repairFixture(d,d.state.repairs.rounds[0],review),/fixture transient artist/);
 d=await detail(id);assert.equal(maxActive,3);assert.deepEqual(d.plan!.scenes.filter(s=>repairSceneCheckpoint(d,1,s.sceneId!)).map(s=>s.sceneId).sort(),['scene-0','scene-2']);
 assert.equal(fingerprint(d.state.timeline),fingerprint(timeline),'failed concurrent repair cannot partially replace assembled timeline');
 await repairFixture(d,d.state.repairs.rounds[0],review);d=await detail(id);
 assert.equal(d.state.repairs.rounds[0].status,'assembled');assert.equal(sourceCalls,1,'art-only repair must reuse the unchanged source review');
 assert.equal(painted.filter(i=>i===0).length,1);assert.equal(painted.filter(i=>i===2).length,1);assert.equal(painted.filter(i=>i===1).length,2);
 console.log('PASS three independent scene artists run concurrently; both successful checkpoints survive one failure; retry paints only failed scene; assembly commits after all pass. Model responses are fixtures, DB/Remotion artifacts are real.');
 localReview=true;
 const localFinding=await reviewCandidate(d);
 d=await detail(id);
 const localRound={number:2,kind:'rough',status:'pending',mode:'generation',input:localFinding.key,binding:await repairBinding(d,localFinding),findings:localFinding};
 d.state.repairs.rounds.push(localRound);
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(d.state.repairs),id]);
 const before=structuredClone(d.state.timeline),priorPaints=painted.length;
 await repairFixture(d,localRound,localFinding);
 d=await detail(id);
 assert.equal(patchCalls,1);assert.equal(directorCalls,1);assert.equal(painted.length,priorPaints);assert.equal(sourceCalls,2);
 assert.deepEqual(d.state.repairs.rounds[1].patchOnly,['scene-1']);
 assert.match(d.state.timeline.tracks.visual[1].tsx,/#224466/);
 assert.ok(!d.state.timeline.tracks.visual[1].tsx.includes('Unauthorized 77%'));
 const after=structuredClone(d.state.timeline);after.tracks.visual[1]=before.tracks.visual[1];
 assert.deepEqual(after,before,'the local patch must not change other visuals, audio or timing');
 console.log('PASS mixed caption and visual blockers preserve other scenes, exclude unrelated article text, and patch one TSX without a director or repaint.');
 localReview=false;
 // Make the first reviewer call fail after the new cut has become current.
 const originalCut=d.state.currentcut;
 await assert.rejects(reviewCandidate(d),/fixture interrupted recheck/);
 const interrupted=await detail(id);
 assert.notEqual(interrupted.state.currentcut.key,originalCut.key);
 const rechecked=await reviewCandidate(interrupted,{publish:false});
 assert.equal(scopedCalls,2);assert.equal(rechecked.pass,true);assert.equal(rechecked.sourceReviewPerformed,true);
 assert.ok(rechecked.evidence.images.length<localFinding.evidence.images.length);
 const current=JSON.parse(await readFile(rechecked.packet,'utf8'));
 const prior=JSON.parse(await readFile(localFinding.packet,'utf8'));
 assert.deepEqual(current.targets,[2]);
 console.log('QA fixture sizes',JSON.stringify({sourceCharacters:article.length,excerptCharacters:current.sourcePassages.reduce((n:number,s:any)=>n+s.text.length,0),initialSampledFrames:prior.frameCoverage.length,recheckSampledFrames:new Set([...current.stills.map((f:any)=>f.frame),...current.motionStrips.flatMap((s:any)=>s.windows.flat())]).size,initialAttachments:localFinding.evidence.images.length,recheckAttachments:rechecked.evidence.images.length}));
 for(const index of [0,2]){
  assert.equal(current.render.ranges[index].hash,prior.render.ranges[index].hash);
 assert.equal(current.render.ranges[index].reused,true,'the sealed stateful range and stable neighbor must both be reused');
 }
 assert.notEqual(current.render.ranges[1].hash,prior.render.ranges[1].hash);
 assert.ok(rechecked.evidence.files.some(item=>item.file===localFinding.packet));
 console.log('PASS interrupted recheck resumes on the changed scene and its boundaries; both unaffected ranges including the stateful scene reuse sealed video bytes.');
 sourceRepairScenario=true;
 d=await detail(id);d.plan!.facts.push({source:d.sources[0].id,quote:'Fixture caption reference'});
 await db.query('UPDATE jobs SET plan=? WHERE draft_id=?',[JSON.stringify(d.plan),id]);
 d=await detail(id);const sourceFinding=await reviewCandidate(d);d=await detail(id);
 const repair={number:3,kind:'rough',status:'pending',mode:'generation',input:sourceFinding.key,binding:await repairBinding(d,sourceFinding),findings:sourceFinding};
 d.state.repairs.rounds.push(repair);await db.query("UPDATE jobs SET state=JSON_SET(state,'$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(d.state.repairs),id]);
 const counts={director:directorCalls,source:sourceCalls,paint:painted.length};
 await repairFixture(d,repair,sourceFinding);d=await detail(id);
 assert.equal(directorCalls-counts.director,1,'a failed source check must not regenerate the director proposal');
 assert.equal(sourceCalls-counts.source,1,'caption-only repair reuses unchanged source checks and reviews only the changed claim');
 assert.equal(sourceRepairCalls,1);assert.equal(painted.length,counts.paint);
 assert.equal(d.state.repairs.rounds.at(-1).sourceCorrections,1);assert.equal(d.plan!.caption,'correct title');
 const {pendingSourceCorrection,requiresNewRequest}=await import('../../../shared/types');
 const resumable=structuredClone(d);Object.assign(resumable.state.repairs.rounds.at(-1),{status:'rejected',fidelity:{pass:false,issues:[{reason:'fixture'}]}});resumable.state.stopreason='review-needed';
 assert.equal(pendingSourceCorrection(resumable),true);assert.equal(requiresNewRequest(resumable),false);
 console.log('PASS source failure retains the director proposal, patches only its caption, reuses unchanged factual checks and paints no scenes.');
 exhaustSource=true;const boundedFinding=await reviewCandidate(d);d=await detail(id);
 const bounded={number:4,kind:'rough',status:'pending',mode:'generation',input:boundedFinding.key,binding:await repairBinding(d,boundedFinding),findings:boundedFinding};
 d.state.repairs.rounds.push(bounded);await db.query("UPDATE jobs SET state=JSON_SET(state,'$.repairs',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(d.state.repairs),id]);
 const writes=sourceRepairCalls,proposals=directorCalls;
 await assert.rejects(repairFixture(d,bounded,boundedFinding),/sau 2 lượt vá/);d=await detail(id);
 assert.equal(sourceRepairCalls-writes,2);assert.equal(directorCalls-proposals,1);
 assert.equal(d.state.repairs.rounds.at(-1).status,'rejected');assert.equal(requiresNewRequest(d),true);
 console.log('PASS two failed local source corrections stop durably without regenerating the story or allowing an unbounded retry.');
}finally{try{await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await removeFixtureWorkspace(storage,id);}finally{await db.end();}}
