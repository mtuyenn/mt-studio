import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {db,storage,transaction} from '../src/config/db';
import {detail} from '../src/models/studio';
import {inclusiveDateIssues,conditionGroups,conditionIssues,artifactStrings} from '../src/services/fidelity';
import {candidateKey,requirePassingCut,repairPlan} from '../src/services/roughCut';
import {fileIdentity} from '../src/services/artifacts';
import {captureEvidence,receiptHash} from '../src/services/reviewEvidence';
import {visualReviewVersion} from '../../../shared/types';
const dir=path.join(storage,'l4-voiced-pilot');
const saved=JSON.parse(await readFile(path.join(dir,'source-qa-false-pass.json'),'utf8')).detail;
const snapshot=JSON.parse(await readFile(path.join(dir,'current.json'),'utf8'));
const id=crypto.randomUUID(),run=crypto.randomUUID(),replacement=crypto.randomUUID();
try{
 const dates=inclusiveDateIssues(saved.sources,saved.state.copy,saved.state.story);assert.ok(dates.length>=2,'real pilot exclusive dates must be blocked');
 const groups=conditionGroups(saved.sources);assert.equal(groups.length,1);assert.equal(groups[0].conditions.length,3);
 const line=saved.state.story.scenes[3].line;
 const coverage=[{source:groups[0].source,scope:groups[0].scope,applies:true,scopeClaim:line,items:[{index:1,representedBy:['nộp đủ số tiền thuế nợ gốc']},{index:2,representedBy:['hồ sơ về mã số thuế']},{index:3,representedBy:[]}]}];
 const missing=conditionIssues(groups,coverage,artifactStrings([saved.state.copy,saved.state.story]));assert.equal(missing.length,1);assert.ok(missing[0].reason.includes(groups[0].conditions[2]));
 // Counterfactual passing receipt, explicitly a fixture: even with the right
 // current key/file hash it must not override the actual source contradiction.
 const candidate=structuredClone(saved);candidate.state.timeline=saved.state.timeline||snapshot.state.timeline;
 const file=saved.state.currentcut?.file||snapshot.state.currentcut.file,key=await candidateKey(candidate.state.timeline,candidate),encodedHash=await fileIdentity(file);
 const negative=path.join(dir,'rework/held-negative');await mkdir(negative,{recursive:true});const packet=path.join(negative,'packet.json'),manifest=path.join(negative,'manifest.json');
 await writeFile(packet,JSON.stringify({key,encodedHash,render:{origin:'rendered'},fixture:'Counterfactual passing review of saved actual cut; no model inspection claimed',sources:saved.sources,transcript:saved.state.story}));await writeFile(manifest,JSON.stringify({file,encodedHash,fixture:true}));
 const receipt:any={file,key,encodedHash,origin:'rendered',version:visualReviewVersion,pass:true,issues:[],conditionCoverage:coverage,packet,shots:[],evidence:await captureEvidence(packet,[],[],manifest)};receipt.receiptHash=receiptHash(receipt);
 candidate.state.currentcut={file,key,encodedHash};candidate.state.cutreview=receipt;
 await assert.rejects(requirePassingCut(candidate),/Source fidelity remains unresolved/);
 // Replay the actual saved plan as a late result in a separate labeled job.
 // The live pilot, original sources and its running backend remain untouched.
 const round={number:1,kind:'rough',status:'directed',plan:saved.plan,fidelity:{pass:true,issues:[]},findings:{issues:[]}};
 await transaction(async cx=>{await cx.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[L4 SCOPED CHECK] saved pilot late-write gate')",[id]);await cx.query("INSERT INTO jobs(draft_id,status,plan,state,events) VALUES (?,'failed',?,?,JSON_ARRAY())",[id,JSON.stringify(saved.plan),JSON.stringify({run,timeline:candidate.state.timeline,repairs:{version:1,rounds:[round]}})]);});
 const stale=await detail(id);await db.query("UPDATE jobs SET state=JSON_SET(state,'$.run',?) WHERE draft_id=?",[replacement,id]);
 await assert.rejects(repairPlan(stale,stale.state.repairs.rounds[0],round.findings),/Stale/);
 const after=await detail(id);assert.equal(after.state.run,replacement);assert.deepEqual(after.plan,saved.plan);assert.equal(after.state.repairs.rounds[0].status,'directed');
 await writeFile(path.join(dir,'source-gate-regression.json'),JSON.stringify({input:'source-qa-false-pass.json + current.json',dateFindings:dates,conditionGroups:groups,missingConditions:missing,checks:['Actual inclusive-date contradictions rejected','Source group has three independent condition entries','Two represented conditions cannot certify all three','Passing matching-file receipt cannot override source contradictions','Late saved-pilot plan cannot write into replacement run'],fixtureLimit:'Condition coverage and counterfactual passing receipt are test inputs, not a model review. No live pilot state was changed.'},null,2));
 console.log('PASS fresh source gates and late-write rejection against saved actual pilot sources, wording, plan and encoded cut');
}finally{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();}
