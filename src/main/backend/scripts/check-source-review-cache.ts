import assert from 'node:assert/strict';
import {mock} from 'node:test';
let calls=0,last:any;
let conditionMode=false;
mock.module('../src/services/agents/cli.ts',{exports:{model:'source-cache-fixture',ask:async(schema:any,_guide:string,data:any)=>{
 calls++;last=data;
 if(conditionMode)return schema.parse({pass:true,issues:[],uncertainty:[],checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[data.sourceUnits.find((s:any)=>s[2].includes(c.text))[0]],result:'supported',reason:'Fixture positive semantic judgement'})),conditionCoverage:[{groupId:1,applies:true,scopeCandidateId:1,items:[{index:1,candidateIds:[2]},{index:2,candidateIds:[3]}]}]});
 return schema.parse({pass:true,issues:[],uncertainty:[],conditionCoverage:[],checks:data.candidateUnits.map((c:any)=>{
  const row=data.sourceUnits.find((s:any)=>s[2]===c.text);
  return {candidateId:c.id,sourceUnitIds:row?[row[0]]:[],result:row?'supported':'mismatch',reason:row?'Original source supports claim':'Unsupported changed fact'};
 })});
}}});
const {reviewSourceChanges}=await import('../src/services/sourceReviewCache');
const story={scenes:Array.from({length:8},(_,i)=>({sceneId:'scene-'+i,line:'Claim '+i+' is true.'}))};
const copy={captions:{TikTok:'Facts summary'}};
const brief={format:'video',channel:'TikTok',request:'Fixture edit',sources:[{id:1,kind:'url',label:'Original',extracted:['Facts summary','Revised summary','Claim 4 is revised.',...story.scenes.map(s=>s.line)].join('\n')}]};
const first=await reviewSourceChanges(brief,copy,story,[]);assert.equal(first.review.pass,true);assert.equal(calls,1);
const same=await reviewSourceChanges(brief,copy,story,[],first.cache);assert.equal(same.reused,true);assert.equal(calls,1,'unchanged narration/caption costs zero extra AI calls');
const changed=structuredClone(story);changed.scenes[4].line='Claim 4 is revised.';
const delta=await reviewSourceChanges(brief,copy,changed,[],first.cache);assert.equal(delta.review.pass,true);assert.equal(delta.scoped,true);
assert.deepEqual(new Set(last.candidateUnits.map((c:any)=>c.text)),new Set(['Facts summary','Claim 3 is true.','Claim 4 is revised.','Claim 5 is true.']));
assert.equal(delta.review.checks.length,9,'retained and new checks still cover every actual claim');
const caption=await reviewSourceChanges(brief,{captions:{TikTok:'Revised summary'}},story,[],first.cache);assert.equal(caption.review.pass,true);assert.equal(last.candidateUnits.length,1);
const bad=structuredClone(story);bad.scenes[4].line='Invented 900% improvement';assert.equal((await reviewSourceChanges(brief,copy,bad,[],first.cache)).review.pass,false,'a positive model flag cannot conceal an unsupported changed fact');
for(const nextBrief of [{...brief,skill:'Different customer policy'},{...brief,request:'Different requested meaning'},{...brief,sources:[{...brief.sources[0],extracted:brief.sources[0].extracted+'\nChanged source'}]}]){
 const next=await reviewSourceChanges(nextBrief,copy,story,[],first.cache);assert.equal(next.scoped,false);assert.equal(last.candidateUnits.length,9);
}
const tampered=structuredClone(first.cache);tampered.review.checks[0].reason='Modified receipt';const rejected=await reviewSourceChanges(brief,copy,story,[],tampered);assert.equal(rejected.reused,false);assert.equal(rejected.scoped,false);
const reordered={scenes:[story.scenes[1],story.scenes[0],...story.scenes.slice(2)]};assert.equal((await reviewSourceChanges(brief,copy,reordered,[],first.cache)).scoped,false);
conditionMode=true;
const conditions={...brief,sources:[{id:1,kind:'url',label:'Original conditions',extracted:'Hồ sơ\nĐáp ứng đủ 2 điều kiện\n1. Thanh toán phí nếu có\n2. Không thuộc Khoản 2 Điều 4'}]};
const legal={scenes:[{sceneId:'scope',line:'Đáp ứng đủ 2 điều kiện'},{sceneId:'one',line:'Thanh toán phí nếu có'},{sceneId:'two',line:'Không thuộc Khoản 2 Điều 4'}]};
const legalProof=await reviewSourceChanges(conditions,{},legal,[]);assert.equal(legalProof.review.pass,true);
const missingQualifier=structuredClone(legal);missingQualifier.scenes[1].line='Thanh toán phí';
const rejectedQualifier=await reviewSourceChanges(conditions,{},missingQualifier,[],legalProof.cache);assert.equal(rejectedQualifier.scoped,false);assert.equal(rejectedQualifier.review.pass,false,'old passing proof cannot hide an omitted coupled qualifier even if the new model verdict is positive');
console.log('PASS exact source QA reuse costs zero calls; changed claims recheck sibling/neighbor context and caption; complete claim coverage survives. Unsupported facts, changed sources/request/profile, tampered proof and reordered scenes cannot bypass review. AI responses are fixtures.');
