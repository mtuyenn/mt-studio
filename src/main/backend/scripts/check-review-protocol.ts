import assert from 'node:assert/strict';
import {mock} from 'node:test';
let calls=0,deltaMode=false,contextMode=false;
let conditionsMode:'unrelated'|'missing-qualifier'|'valid'|undefined;
mock.module('../src/services/agents/cli.ts',{exports:{model:'review-protocol-fixture',ask:async(schema:any,_instructions:string,data:any,_photos?:unknown,_documents?:unknown,options?:any)=>{
 if(contextMode){
  assert.equal(options.effort,'high');assert.equal(data.candidateUnits.length,1);
  assert.ok(data.sourceUnits.some((r:any)=>r[2]==='Cá nhân kinh doanh có doanh thu năm không vượt mức quy định không chịu thuế.'));
  assert.ok(data.sceneContexts[0].visibleText.includes('Cá nhân kinh doanh có doanh thu năm không vượt mức quy định không chịu thuế.'));
  return schema.parse({pass:true,conditionCoverage:[],issues:[],uncertainty:[],checks:[{candidateId:data.candidateUnits[0].id,sourceUnitIds:[],result:'nonfactual',reason:'Contextual heading'}]});
 }
 if(deltaMode){
  assert.equal(data.reviewMode,'scoped-claims');
  assert.ok(data.sourceRegistry.every((source:any)=>data.sourceUnits.some((row:any)=>row[1]===source.id)));
  assert.deepEqual(data.sceneContexts.map((s:any)=>s.narration),['Vé xe buýt nội tỉnh']);
  assert.deepEqual(data.candidateUnits.map((c:any)=>c.text),['Vé xe buýt nội tỉnh']);
  assert.ok(data.sourceUnits.some((row:any)=>row[2]==='Vé xe buýt nội tỉnh'));
  assert.ok(!JSON.stringify(data.sourceUnits).includes('Chương hoàn toàn khác'));
  return schema.parse({pass:true,conditionCoverage:[],issues:[],uncertainty:['Unrelated source sections are outside this excerpt.'],checks:[{candidateId:data.candidateUnits[0].id,sourceUnitIds:[1],result:'supported',reason:''}]});
 }
 if(conditionsMode){
  return schema.parse({pass:true,issues:[],uncertainty:[],
   checks:data.candidateUnits.map((unit:any)=>({candidateId:unit.id,sourceUnitIds:[unit.id+2],result:'supported',reason:''})),
   conditionCoverage:[{groupId:1,applies:true,scopeCandidateId:1,items:[
    {index:1,candidateIds:[1]},{index:2,candidateIds:[conditionsMode==='unrelated'?1:2]}]}]});
 }
 calls++;assert.equal(JSON.stringify(data).includes('duplicate-transcript'),false,'page analysis must not be duplicated in reviewer input');
 if(calls===2)assert.ok(data.reviewCorrection.includes('IDs'));
 return schema.parse({pass:true,issues:[],conditionCoverage:[],uncertainty:[],checks:[{candidateId:calls===1?999:1,sourceUnitIds:[1],result:'supported',reason:''}]});
}}});
const {QACriticAgent,reviewCatalog,sourceReviewInput}=await import('../src/services/agents/QACriticAgent');
const selected=reviewCatalog([],{captions:{TikTok:'Actual caption',Facebook:'Unused wrong caption',Threads:'Unused second caption'}},{scenes:[{line:'Actual narration'}]},'video','TikTok');
assert.deepEqual(selected.candidateUnits.map((unit:any)=>unit.text),['Actual caption','Actual narration'],'review only the caption of the channel being produced');
assert.equal(await sourceReviewInput({channel:'TikTok'}, {captions:{TikTok:'Actual',Facebook:'Unused A'}},{}),await sourceReviewInput({channel:'TikTok'}, {captions:{TikTok:'Actual',Facebook:'Unused B'}},{}),'an unused platform caption cannot invalidate a valid source check');
const result=await QACriticAgent({sources:[{id:1,kind:'text',label:'source',extracted:'Nội dung nguồn',analysis:{pages:[{text:'duplicate-transcript'}]}}]}, {}, {scenes:[{line:'Nội dung đã duyệt'}]});
assert.equal(result.pass,true);assert.equal(calls,2);
assert.equal(result.coverage[0].claim,'Nội dung đã duyệt');assert.equal(result.coverage[0].quote,'Nội dung nguồn');
const catalog=reviewCatalog([{id:1,extracted:'source words'}],{captions:{TikTok:'Caption'}},{facts:[{quote:'fake-source-ledger'}],scenes:[{line:'Actual narration',screenText:['Visible'],visualBrief:'not-a-rendered-claim'}]});
assert.deepEqual(catalog.candidateUnits.map(c=>c.text),['Caption','Actual narration','Visible']);
const video=reviewCatalog([],{captions:{TikTok:'Published'},title:'Unused title',price:'0đ',cta:'Unused proposed CTA'},{scenes:[{line:'Actual narration',screenText:['Visible']}]},'video');
assert.deepEqual(video.candidateUnits.map(c=>c.text),['Published','Actual narration','Visible'],'video metadata must not masquerade as rendered/ spoken wording');
const first={captions:{TikTok:'Short',Facebook:'Long',Threads:'Thread'}};
const reordered={captions:{Threads:'Thread',Facebook:'Long',TikTok:'Short'}};
const brief={format:'video',sources:[]},story={scenes:[{line:'Actual narration'}]};
assert.equal(await sourceReviewInput(brief,first,story),await sourceReviewInput(brief,reordered,story),'JSON object member order cannot invalidate an equivalent source review');
assert.notEqual(await sourceReviewInput(brief,first,story),await sourceReviewInput(brief,{captions:{...reordered.captions,TikTok:'Changed'}},story));
console.log('PASS reviewer uses exact catalog IDs with bounded correction for invalid IDs; literal wording cannot be paraphrased; source ledger/direction cannot masquerade as candidate speech; no duplicated page transcript or creative repair.');
const conditions={sources:[{id:1,kind:'text',label:'Nguồn',extracted:'Hồ sơ\nĐáp ứng đủ 2 điều kiện\n1. Thanh toán phí (nếu có)\n2. Không thuộc Khoản 2 Điều 4'}]};
const sceneReview=(line:string)=>QACriticAgent(conditions,{}, {scenes:[{line},{line:'Không thuộc Khoản 2 Điều 4'}]});
conditionsMode='unrelated';await assert.rejects(sceneReview('Thanh toán phí nếu có'),/source line for that specific condition/);
conditionsMode='missing-qualifier';assert.equal((await sceneReview('Thanh toán phí')).pass,false);
conditionsMode='valid';assert.equal((await sceneReview('Thanh toán phí nếu có')).pass,true);
console.log('PASS a positive model verdict cannot cover condition 2 with evidence for condition 1 or omit an explicit if-any qualifier.');

deltaMode=true;
const changed={scenes:[{line:'Cảnh đã duyệt'},{line:'Vé xe buýt nội tỉnh'}]};
const original={scenes:[{line:'Cảnh đã duyệt'},{line:'Vé xe'}]};
const delta=await QACriticAgent({sources:[{id:1,kind:'url',extracted:['Vé xe buýt nội tỉnh','Cảnh đã duyệt',...Array(60).fill('Phần khác về thủy sản'), 'Chương hoàn toàn khác'].join('\n')}]},{},changed,[],
 {copy:{},story:original,review:{checks:[{candidateId:1,sourceUnitIds:[2],result:'supported',reason:''}]},claims:['Vé xe'],findings:['Sửa phạm vi vé xe buýt']});
assert.equal(delta.pass,true);assert.deepEqual(new Set(delta.coverage.map(c=>c.claim)),new Set(['Cảnh đã duyệt','Vé xe buýt nội tỉnh']));
assert.equal(delta.uncertainty.length,1,'a general excerpt limitation remains recorded without manufacturing an unrelated content blocker');
console.log('PASS a changed fact sends only its new claim and relevant original passages; the unchanged source check remains in the combined verdict.');
const {relevantPassages}=await import('../src/services/repairSources');
const compoundRows=[{id:1,source:1,text:'Document overview',region:'title'},
 ...Array.from({length:80},(_,i)=>({id:i+2,source:1,
  text:i===18?'Các nhóm không chịu thuế gồm:':i===39?'Sản phẩm và dịch vụ phần mềm không chịu thuế.':'Máy móc thiết bị phụ tùng vật tư nhập khẩu để nghiên cứu khoa học phát triển công nghệ '+i,
  region:i===18?'governing-heading':i===39?'software':'equipment'}))];
const compound='Sản phẩm và dịch vụ phần mềm không chịu thuế; '+Array(8).fill('Máy móc thiết bị phụ tùng vật tư nhập khẩu để nghiên cứu khoa học phát triển công nghệ').join(' ')+'.';
const compoundSelected=relevantPassages(compoundRows,[compound]);
assert.ok(compoundSelected.some(row=>row.region==='software'),'a short predicate in a long compound claim must retain its own source evidence');
assert.ok(compoundSelected.some(row=>row.region==='equipment'));
assert.ok(compoundSelected.some(row=>row.region==='governing-heading'),'selected list items must retain the introduction that defines their status');
console.log('PASS clause retrieval preserves both the short software predicate and the longer equipment predicate without changing candidate wording.');
const financeRows=Array.from({length:90},(_,i)=>({id:i+1,source:1,text:i===35?'Cấp tín dụng theo quy định.':i===55?'Kinh doanh ngoại tệ.':i===75?'Sản phẩm phái sinh tài chính.':'Bảo hiểm con người và bảo hiểm nông nghiệp '+i,region:''}));
const finance=relevantPassages(financeRows,[Array(12).fill('Bảo hiểm con người và bảo hiểm nông nghiệp').join(' ')+', cấp tín dụng, ngoại tệ, phái sinh.']);
for(const id of [36,56,76])assert.ok(finance.some(row=>row.id===id),'each comma-separated financial predicate needs its own source');
contextMode=true;deltaMode=false;conditionsMode=undefined;
const contextQuote='Cá nhân kinh doanh có doanh thu năm không vượt mức quy định không chịu thuế.';
const contextSources=[{id:1,kind:'url',extracted:['Quy định đối tượng:',...Array(80).fill('Bảng số liệu máy công nghiệp'),contextQuote].join('\n')}];
const beforeContext={scenes:[{line:'',screenText:['NHÓM NHỎ',contextQuote]}]},afterContext={scenes:[{line:'',screenText:['NHÓM NHỎ CẬP NHẬT',contextQuote]}]};
const beforeUnits=reviewCatalog(contextSources,{},beforeContext).candidateUnits;
const contextSourceId=reviewCatalog(contextSources,{},beforeContext).sourceUnits.find(s=>s.text===contextQuote)!.id;
const contextReview=await QACriticAgent({sources:contextSources},{},afterContext,[],{copy:{},story:beforeContext,claims:[],findings:[],review:{checks:beforeUnits.map(u=>({candidateId:u.id,sourceUnitIds:u.text===contextQuote?[contextSourceId]:[],result:u.text===contextQuote?'supported':'nonfactual',reason:''})),coverage:[{source:1,claim:contextQuote,quote:contextQuote}]}});
assert.equal(contextReview.pass,true);
console.log('PASS a changed heading retains the source evidence of its unchanged scene context, while financial list clauses each retrieve their own evidence.');
