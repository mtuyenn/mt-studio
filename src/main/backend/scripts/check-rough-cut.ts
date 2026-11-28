import assert from 'node:assert/strict';
import {db,storage,transaction} from '../src/config/db';
import {detail} from '../src/models/studio';
import {repairPlan,candidateKey,voicedReview,requirePassingCut} from '../src/services/roughCut';
import {fileIdentity} from '../src/services/artifacts';
import {visualReviewVersion} from '../../../shared/types';
import {runStep} from '../src/jobs/queue';
import {contactSheet,exportVersion} from '../src/services/render';
import {video} from '../src/services/video';
import {compileScene} from '../src/services/sceneCode';
import {ffmpeg,run as execMedia} from '../src/config/media';
import {mkdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import type {Plan,TimelineState} from '../../../shared/types';

const id=crypto.randomUUID(),run=crypto.randomUUID();
const timeline:TimelineState={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#111522',tracks:{visual:[{id:'visual',scene:'scene-1',label:'L4 scoped check',start:0,duration:15,offset:0,background:'#112233'}],text:[],voice:[],music:[]}};
const plan:Plan={engine:'scoped-check',warning:'',angle:'',caption:'',price:'',cta:'',facts:[],musicMood:'none',scenes:[{sceneId:'scene-1',line:'',source:null,durationSeconds:.5}]};
const changes=[{scene:'scene-1',art:true,timing:false,story:false,recheckContinuation:'scene-2'}];
async function seed(state:unknown){await transaction(async cx=>{await cx.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[L4 SCOPED CHECK] resume and evidence')",[id]);await cx.query("INSERT INTO jobs(draft_id,status,state,plan,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(state),JSON.stringify(plan)]);});}
try {
 if(process.argv.includes('--late')){
  const round={number:1,kind:'rough',status:'directed',plan,fidelity:{pass:true,issues:[]},findings:{issues:[]},changes};
  await seed({run,timeline,repairs:{version:1,rounds:[round]}});const stale=await detail(id),nextRun=crypto.randomUUID();
  await db.query("UPDATE jobs SET state=JSON_SET(state,'$.run',?) WHERE draft_id=?",[nextRun,id]);
  await assert.rejects(repairPlan(stale,stale.state.repairs.rounds[0],round.findings),/Stale/);
  const after=await detail(id);assert.equal(after.state.run,nextRun);assert.equal(after.state.repairs.rounds[0].status,'directed');assert.deepEqual(after.state.timeline,timeline);
  console.log('PASS late repair result cannot write into a replacement run');
 }else if(process.argv.includes('--transient')){
  const bad=structuredClone(timeline);bad.tracks.visual[0].code=await compileScene("export default function Scene(){throw Error('scoped transient render');}");
  const round={number:1,kind:'rough',status:'assembled',plan,fidelity:{pass:true,issues:[]},findings:{issues:[]},changes};
  await seed({run,timeline:bad,repairs:{version:1,rounds:[round]}});
  await assert.rejects(runStep(id,'visual',run),/scoped transient render/);const failed=await detail(id);
  assert.equal(failed.status,'failed');assert.equal(failed.state.repairs.rounds.length,1);assert.equal(failed.state.repairs.rounds[0].status,'assembled');assert.deepEqual(failed.state.repairs.rounds[0].changes,changes);
  const file=path.join(storage,'l4-voiced-pilot','encoded-check','candidate.mp4');
  const recovered={...failed,state:{...failed.state,timeline}};const receipt={key:await candidateKey(timeline,recovered),file,encodedHash:await fileIdentity(file),pass:true,issues:[],version:visualReviewVersion};
  await db.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify({...recovered.state,currentcut:receipt,cutreview:receipt}),id]);
  await runStep(id,'visual',run);const resumed=await detail(id);assert.equal(resumed.state.repairs.rounds.length,1);assert.equal(resumed.state.repairs.rounds[0].status,'checked');assert.deepEqual(resumed.state.repairs.rounds[0].changes,changes);
  await import('node:fs/promises').then(fs=>fs.writeFile(path.join(storage,'l4-voiced-pilot/transient.json'),JSON.stringify({failure:failed.error,before:failed.state.repairs,after:resumed.state.repairs,fixture:'Passing recovery review is preseeded to isolate retry state from the external model'},null,2)));
  console.log('PASS actual renderer failure and stage retry preserve assembled candidate receipt and creative budget');
 }else if(process.argv.includes('--local')){
  const tsx="import {AbsoluteFill} from 'remotion'; export default function Scene(){return <AbsoluteFill style={{background:'#112233',justifyContent:'center',alignItems:'center'}}><div style={{width:300,height:300,background:'#cc4444'}}/></AbsoluteFill>}";
  const old={...plan,scenes:[1,2].map(i=>({...plan.scenes[0],tsx,sceneId:'scene-'+i,visualBrief:'A red square centered on a navy field',screenText:[]}))};
  const next={...old,scenes:[{...old.scenes[0],visualBrief:'Keep the red square and navy field from the incoming neighbor image. Add a small moving gold ring around the red square during this scene; keep the square visible at the final frame.'},old.scenes[1]]};
  const round={number:1,kind:'rough',status:'directed',plan:next,fidelity:{pass:true,issues:[]},findings:{issues:[{scene:1,kind:'request',blocking:true,reason:'Scoped test request: add moving gold ring only in scene 1'}]}};
  await seed({run,timeline,repairs:{version:1,rounds:[round]}});await db.query('UPDATE jobs SET plan=? WHERE draft_id=?',[JSON.stringify(old),id]);
  let d=await detail(id);const before=await video(d.brand,d.channel,d.template,old,[],async()=>{});
  const file=await exportVersion({id:0,number:0,approved:0,caption:'',created:'',timeline:before},'rough');const evidence=await contactSheet(before,file);
  round.findings={...round.findings,shots:evidence.shots} as any;
  await db.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify({run,timeline:before,repairs:{version:1,rounds:[round]}}),id]);
  d=await detail(id);await repairPlan(d,d.state.repairs.rounds[0],round.findings);const after=await detail(id);
  assert.equal(after.state.timeline.tracks.visual[1].code,before.tracks.visual[1].code);assert.notEqual(after.state.timeline.tracks.visual[0].code,before.tracks.visual[0].code);
  await voicedReview(id);const reviewed=await detail(id);assert.equal(reviewed.state.repairs.rounds[0].status,'checked');assert.ok(reviewed.state.repairs.rounds[0].recheck);
  await import('node:fs/promises').then(fs=>fs.writeFile(path.join(storage,'l4-voiced-pilot/local-repair.json'),JSON.stringify({fixtureFidelity:'Preseeded passing receipt for content-free scoped geometry test; no factual QA claim',before,after:reviewed,neighborFrames:evidence.shots},null,2)));
  console.log('PASS local scene-art repair uses actual encoded neighboring Remotion frames, reuses other scene code, and independently rechecks');
 }else if(process.argv.includes('--structural')){
  const old={...plan,scenes:[1,2,3].map(i=>({...plan.scenes[0],sceneId:'scene-'+i}))};
  const next={...old,scenes:[old.scenes[2],old.scenes[1]]};
  const round={number:1,kind:'rough',status:'directed',plan:next,fidelity:{pass:true,issues:[]},findings:{issues:[]}};
  await seed({run,timeline,repairs:{version:1,rounds:[round]}});await db.query('UPDATE jobs SET plan=? WHERE draft_id=?',[JSON.stringify(old),id]);
  const d=await detail(id);await repairPlan(d,d.state.repairs.rounds[0],round.findings);const after=await detail(id);
  assert.deepEqual(after.state.timeline.tracks.visual.map((c:any)=>c.scene),['scene-3','scene-2']);assert.equal(after.state.timeline.tracks.visual[1].start,15);
  assert.ok(after.state.repairs.rounds[0].changes.length,'structural removal and ordering must retain a material story change receipt');
  console.log('PASS structural scene count/order repair and durable story receipt');
 }else if(process.argv.includes('--encoded')){
  timeline.tracks.visual[0].cues=[{word:'23/10',at:7,provenance:'estimate',granularity:'token'}];
  timeline.tracks.visual[0].tsx="export default function Scene({cueFrame}){return cueFrame('23/10',0)}";
  const dir=path.join(storage,'l4-voiced-pilot','encoded-check');await mkdir(dir,{recursive:true});
  const file=path.join(dir,'candidate.mp4');
  await execMedia(ffmpeg,['-y','-loglevel','error','-f','lavfi','-i','color=c=red:size=360x640:rate=30:duration=0.5','-c:v','libopenh264',file],{windowsHide:true});
  const evidence=await contactSheet(timeline,file);
  const expected=path.join(dir,'expected.png');
  await execMedia(ffmpeg,['-y','-loglevel','error','-i',file,'-vf','select=eq(n\\,0)','-frames:v','1',expected],{windowsHide:true});
  assert.ok((await readFile(evidence.shots[0].file)).equals(await readFile(expected)),'QA frame must decode encoded red candidate, not blue timeline rerender');
  assert.ok(evidence.shots.some(s=>s.frame===7),'a motion-only phrase cue needs an encoded review frame even when timing is estimated');
  console.log('PASS QA frame pixels come from encoded candidate');
 }else if(process.argv.includes('--guard')){
  await seed({run,timeline});const d=await detail(id);
  const file=path.join(storage,'l4-voiced-pilot','encoded-check','candidate.mp4');
  const good={key:await candidateKey(timeline,d),file,encodedHash:await fileIdentity(file),pass:true,issues:[],version:visualReviewVersion};
  for(const receipt of [undefined,{...good,pass:false},{...good,issues:[{blocking:true}]},{...good,key:'stale'},{...good,encodedHash:'tampered'}]){
   await db.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify({run,timeline,currentcut:good,cutreview:receipt}),id]);
   await assert.rejects(runStep(id,'render',run),/passing.*receipt/i);
   assert.equal((await detail(id)).output,null);
  }
  await db.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify({run,timeline,currentcut:good,cutreview:good}),id]);
  await requirePassingCut(await detail(id));
  await runStep(id,'render',run);const output=(await detail(id)).output!;assert.equal(output.approved,0);assert.equal(output.number,1);
  assert.equal((await runStep(id,'render',run)).cached,true);assert.equal((await detail(id)).output?.id,output.id);
  await assert.rejects(runStep(id,'render',crypto.randomUUID()),/old|cũ/);assert.equal((await detail(id)).output?.id,output.id);
  console.log('PASS exact candidate receipt guard, unapproved export, duplicate retry and stale run rejection');
 }else{
  const round={number:1,kind:'rough',status:'assembled',plan,fidelity:{pass:true,issues:[]},findings:{issues:[]},changes};
  await seed({run,timeline,repairs:{version:1,rounds:[round]}});
  const d=await detail(id);await repairPlan(d,d.state.repairs.rounds[0],round.findings);
  const after=await detail(id);
  assert.deepEqual(after.state.repairs.rounds[0].changes,changes,'assembled retry must preserve actual change receipt');
  assert.deepEqual(after.state.timeline,timeline,'assembled retry must not rebuild candidate');
  const file=path.join(storage,'l4-voiced-pilot','encoded-check','candidate.mp4');
  const receipt={key:await candidateKey(timeline,after),file,encodedHash:await fileIdentity(file),pass:true,issues:[],version:visualReviewVersion};
  await db.query("UPDATE jobs SET state=JSON_SET(state,'$.currentcut',CAST(? AS JSON),'$.cutreview',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify(receipt),JSON.stringify(receipt),id]);
  await voicedReview(id);const checked=await detail(id);
  assert.equal(checked.state.repairs.rounds[0].status,'checked');assert.deepEqual(checked.state.repairs.rounds[0].changes,changes);assert.equal(checked.state.repairs.rounds.length,1);
  const exhausted={...checked.state,visual:false,cutreview:{...receipt,pass:false,issues:[{blocking:true,reason:'fixture material issue'}]},repairs:{version:1,rounds:[...checked.state.repairs.rounds,{number:2,kind:'rough',status:'checked',changes:[],recheck:{pass:false}}]}};
  await db.query('UPDATE jobs SET state=? WHERE draft_id=?',[JSON.stringify(exhausted),id]);
  for(let retry=0;retry<2;retry++){await assert.rejects(voicedReview(id),/Hai lượt sửa bản cắt/);const stopped=await detail(id);assert.equal(stopped.state.stopreason,'two-round-exhaustion');assert.equal(stopped.state.repairs.rounds.length,2);assert.deepEqual(stopped.state.repairs.rounds[0].changes,changes);assert.ok(stopped.state.currentcut.file);}
  console.log('PASS assembled retry resumes recheck without rewriting changes; two-round exhaustion survives retry');
 }
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
