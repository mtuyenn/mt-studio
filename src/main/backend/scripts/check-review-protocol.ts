import assert from 'node:assert/strict';
import {mock} from 'node:test';
let calls=0;
mock.module('../src/services/agents/cli.ts',{exports:{model:'review-protocol-fixture',ask:async(schema:any,_instructions:string,data:any)=>{
 calls++;assert.equal(JSON.stringify(data).includes('duplicate-transcript'),false,'page analysis must not be duplicated in reviewer input');
 if(calls===2)assert.ok(data.reviewCorrection.includes('IDs'));
 return schema.parse({pass:true,issues:[],conditionCoverage:[],uncertainty:[],checks:[{candidateId:calls===1?999:1,sourceUnitIds:[1],result:'supported',reason:''}]});
}}});
const {QACriticAgent,reviewCatalog}=await import('../src/services/agents/QACriticAgent');
const result=await QACriticAgent({sources:[{id:1,kind:'text',label:'source',extracted:'Nội dung nguồn',analysis:{pages:[{text:'duplicate-transcript'}]}}]}, {}, {scenes:[{line:'Nội dung đã duyệt'}]});
assert.equal(result.pass,true);assert.equal(calls,2);
assert.equal(result.coverage[0].claim,'Nội dung đã duyệt');assert.equal(result.coverage[0].quote,'Nội dung nguồn');
const catalog=reviewCatalog([{id:1,extracted:'source words'}],{captions:{TikTok:'Caption'}},{facts:[{quote:'fake-source-ledger'}],scenes:[{line:'Actual narration',screenText:['Visible'],visualBrief:'not-a-rendered-claim'}]});
assert.deepEqual(catalog.candidateUnits.map(c=>c.text),['Caption','Actual narration','Visible']);
const video=reviewCatalog([],{captions:{TikTok:'Published'},title:'Unused title',price:'0đ',cta:'Unused proposed CTA'},{scenes:[{line:'Actual narration',screenText:['Visible']}]},'video');
assert.deepEqual(video.candidateUnits.map(c=>c.text),['Published','Actual narration','Visible'],'video metadata must not masquerade as rendered/ spoken wording');
console.log('PASS reviewer uses exact catalog IDs with bounded correction for invalid IDs; literal wording cannot be paraphrased; source ledger/direction cannot masquerade as candidate speech; no duplicated page transcript or creative repair.');
