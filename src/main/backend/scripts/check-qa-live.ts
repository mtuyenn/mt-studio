import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {db} from '../src/config/db';
import {withJob} from '../src/services/activity';
import type {Plan} from '../../../shared/types';

// Deliberately excluded from test-workflow.mjs because this spends model quota.
if(!process.argv.includes('--live'))throw Error('Run with --live to authorize real Antigravity calls.');
const {checkSceneContent}=await import('../src/services/sceneContent');
const {QACriticAgent}=await import('../src/services/agents/QACriticAgent');
const {model}=await import('../src/services/agents/cli');
assert.match(model,/^gemini-/,'Use the configured Gemini model for this check.');
const resumeAt=process.argv.indexOf('--resume');
const resumeFile=resumeAt<0?undefined:process.argv[resumeAt+1];
if(resumeAt>=0&&!resumeFile)throw Error('Provide the saved live report after --resume.');
const previous=resumeFile?JSON.parse(await readFile(resumeFile,'utf8')):undefined;
if(previous){
 assert.equal(previous.model,model);
 for(const name of ['unused variable cannot supply negation','missing if clause'])assert.ok(previous.results.some((r:any)=>r.case===name&&r.pass===false&&r.issues.length));
 for(const name of ['15 and percent split over spans','complete condition split over spans','source QA only reviews the selected channel'])assert.ok(previous.results.some((r:any)=>r.case===name&&r.pass===true));
 assert.ok(!Object.keys(previous.profileOutputs||{}).length,'Resume is limited to the unfinished profile checks.');
}
const id=previous?path.basename(resumeFile!,'.json').replace(/^qa-live-/, ''):crypto.randomUUID(),run=crypto.randomUUID(),started=previous?.attempts?.[0]?.started||Date.now();
assert.match(id,/^[0-9a-f-]{36}$/i);
const scene=(line:string,tsx:string):Plan['scenes'][number]=>({sceneId:'qa-fixture',source:null,line,screenText:[],tsx});
const results:{case:string;pass:boolean;issues:unknown}[]=previous?.results||[];
const sourceOnly=process.argv.includes('--source-only');
const profiles=process.argv.includes('--profiles');
assert.ok(!profiles||!sourceOnly,'Run --profiles with the complete QA regression cases.');
assert.ok(!previous||profiles,'Resume requires --profiles.');
const profileOutputs:Record<string,unknown>={};
const reportAt=process.argv.indexOf('--report');
if(reportAt>=0&&!process.argv[reportAt+1])throw Error('Provide an output file after --report.');
const reportFile=resumeFile?path.resolve(resumeFile):reportAt>=0?path.resolve(process.argv[reportAt+1]):undefined;
const usage=async()=>{
 const [rows]=await db.query<import('mysql2').RowDataPacket[]>('SELECT events FROM jobs WHERE draft_id=?',[id]);
 return [...previous?.attempts||[],...(rows[0]?.events||[]).flatMap((event:any)=>event.modelUsage?[event.modelUsage]:[])];
};
async function saveReport(error?:unknown){
 const calls=await usage();
 const report={model,elapsedSeconds:Math.round((Date.now()-started)/1000),calls:calls.length,
  tokens:calls.reduce((sum:number,call:any)=>sum+(call.usage?.total_tokens||0),0),attemptsWithoutTokenUsage:calls.filter((call:any)=>!call.usage).length,results,profileOutputs,attempts:calls,
  error:error instanceof Error?error.message:error};
 if(reportFile){await mkdir(path.dirname(reportFile),{recursive:true});await writeFile(reportFile,JSON.stringify(report,null,2));}
 console.log(JSON.stringify({...report,profileOutputs:undefined,attempts:undefined,reportFile},null,2));
}
try{
 await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] bounded live Gemini QA')",[id]);
 await db.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'failed',?,JSON_ARRAY())",[id,JSON.stringify({run})]);
 if(!previous)await withJob(id,run,async()=>{
  if(!sourceOnly){
   const bad=[
    {name:'unused variable cannot supply negation',line:'Không áp dụng cho hộ kinh doanh nhỏ',tsx:'export default function Scene(){const unused="Không áp dụng cho hộ kinh doanh nhỏ";return <div>áp dụng cho hộ kinh doanh nhỏ</div>}',reason:/không|phủ định|đảo nghĩa|negation/iu},
    {name:'missing if clause',line:'Được miễn thuế nếu có giấy xác nhận',tsx:'export default function Scene(){return <div>Được miễn thuế</div>}',reason:/nếu|điều kiện|giấy xác nhận|condition/iu},
    {name:'component prop cannot erase condition',line:'Được miễn thuế nếu có giấy xác nhận',tsx:'function Badge(p){return <span>{p.label}</span>}export default function Scene(){return <Badge label="Được miễn thuế"/>}',reason:/nếu|điều kiện|giấy xác nhận|condition/iu},
    {name:'computed rate changes approved percentage',line:'Thuế suất 5%',tsx:'export default function Scene(){const rate=3*5;return <div>Thuế suất {rate}%</div>}',reason:/15|5|phần trăm|percent|thuế suất/iu},
   ];
   for(const test of bad){
    console.log('LIVE CASE:',test.name);
    const result=await checkSceneContent(scene(test.line,test.tsx));
    results.push({case:test.name,pass:result.pass,issues:result.issues});
    assert.equal(result.pass,false,test.name);
    assert.ok(result.issues.some(issue=>test.reason.test(issue)),test.name+' must identify the actual semantic defect');
   }
   const before=(await usage()).length;
   for(const test of [
    {name:'15 and percent split over spans',line:'Thuế suất 15%',tsx:'export default function Scene(){return <div><span>Thuế suất 15</span><span>%</span></div>}'},
    {name:'complete condition split over spans',line:'Được miễn thuế nếu có giấy xác nhận',tsx:'export default function Scene(){return <div><span>Được miễn thuế</span><span>nếu có giấy xác nhận</span></div>}'},
   ]){
    const result=await checkSceneContent(scene(test.line,test.tsx));
    results.push({case:test.name,pass:result.pass,issues:result.issues});assert.equal(result.pass,true,test.name);
   }
   assert.equal((await usage()).length,before,'valid formatting must not consume model quota');
  }
  console.log('LIVE CASE: selected-channel source QA');
  const review=await QACriticAgent({format:'video',channel:'TikTok',sources:[{id:1,kind:'url',label:'Synthetic QA fixture',extracted:'Hộp cà phê gồm 3 gói. Khối lượng mỗi gói là 100 g.'}]},
   {captions:{TikTok:'Hộp cà phê gồm 3 gói',Facebook:'Hộp cà phê gồm 5 gói',Threads:'Khối lượng mỗi gói là 200 g'}},
   {scenes:[{line:'Khối lượng mỗi gói là 100 g'}]});
  results.push({case:'source QA only reviews the selected channel',pass:review.pass,issues:review.issues});
  assert.equal(review.pass,true,'unused platform captions must not reject the selected video');
 },AbortSignal.timeout(180000),'qa-validation');
 if(profiles){
  const {CreativeDirectorAgent,reviseSceneFields}=await import('../src/services/agents/StoryboardAgent');
  const {customerChannelProfile}=await import('../src/services/customerProfile');
  const {defaultChannelProfile}=await import('../../../shared/types');
  const {configureChannelProfile}=await import('../src/services/channelOutro');
  const {explicitVisualReuse,validateArtAssets}=await import('../src/services/creative');
  const source='Tư liệu kiểm thử nội bộ, không phải văn bản pháp luật. Quy trình SW-17 có ba bước. Bước 1: người gửi nhập mục đích và tải tệp PDF. Bước 2: người duyệt dùng nút Yêu cầu bổ sung nếu thiếu tệp PDF. Bước 3: chỉ chọn Hoàn tất khi đủ tệp PDF và có xác nhận của người phê duyệt. Hồ sơ không được duyệt tự động.';
  const common={format:'video',channel:'TikTok',topic:'Quy trình duyệt đề xuất nội bộ',images:[],
   evidence:{facts:[{source:1,quote:source}]},
   request:['Create exactly two scenes for a bounded synthetic video test in Vietnamese. Explain only the supplied workflow. Use solid color backdrops with opacity=1, blur=0 and panY=0; omit SVG entirely. Foreground illustrations will carry the subject. Keep each visualBrief under 400 characters and each alternative field under 100 characters. Keep the publishing caption to one sentence. Plan only; do not generate media.'],
   sources:[{id:1,kind:'text',label:'Synthetic internal workflow',extracted:source}]};
  const conciseProfile=configureChannelProfile(await customerChannelProfile(defaultChannelProfile))!;
  const concise=await withJob(id,run,()=>{
   console.log('LIVE CASE: concise client direction');
   return CreativeDirectorAgent({...common,channelProfile:conciseProfile,
    request:[...common.request,'This is a general-audience overview. Use brief headings and a concise narration of at most 45 Vietnamese whitespace-separated words across the two authored scenes. The prepared channel ending is added separately.']});
  },AbortSignal.timeout(240000),'client-concise');
  profileOutputs.concise=concise;
  assert.equal(concise.scenes.length,2);
  const templateQuote='Reuse the approved training template.';
  const detailedBrief={...common,channelProfile:{name:'Học viện Quy Trình',topic:'Đào tạo nghiệp vụ',preset:'custom',
   instructions:'Required: produce Vietnamese professional training for experienced reviewers. Explain all three steps and the exception handling. Keep the exact labels SW-17, Yêu cầu bổ sung and Hoàn tất. Use 75–110 Vietnamese whitespace-separated words of narration across the two scenes. The audience needs detailed operational instructions.'},
   skill:templateQuote+' Its supplied specification is a two-column training layout: step labels on the left, the current action and decision on the right. Use navy #113355 and orange #ee8833. Keep this layout and develop subject-specific workflow illustrations within it.',
   settings:{color:'#113355',tone:'professional'}};
  const detailed=await withJob(id,run,()=>{
   console.log('LIVE CASE: detailed client with a recurring template');
   return CreativeDirectorAgent(detailedBrief);
  },AbortSignal.timeout(240000),'client-detailed');
  profileOutputs.detailed=detailed;
  const mediaFixture={sources:common.sources.map(s=>({...s,kind:'text' as const,media:null,error:null,analysis:null}))};
  validateArtAssets(mediaFixture as any,concise.scenes);validateArtAssets(mediaFixture as any,detailed.scenes);
  assert.equal(detailed.scenes.length,2);
  const wordCount=(plan:typeof concise)=>plan.scenes.map(s=>s.line).join(' ').trim().split(/\s+/u).filter(Boolean).length;
  const conciseWords=wordCount(concise),detailedWords=wordCount(detailed);
  assert.ok(conciseWords<=45,'the concise client must receive the explicitly requested short treatment');
  assert.ok(detailedWords>=75&&detailedWords<=110,'the detailed client must receive the explicitly requested detailed treatment');
  const detailedText=detailed.scenes.flatMap(s=>[s.line,...s.screenText]).join('\n');
  for(const label of ['SW-17','Yêu cầu bổ sung','Hoàn tất'])assert.ok(detailedText.includes(label),'required client terminology: '+label);
  assert.equal(JSON.stringify(detailed).includes(defaultChannelProfile.name),false,'a different client must not inherit the default channel identity');
  assert.equal(explicitVisualReuse(detailed,[detailedBrief.skill,...detailedBrief.request]),true,'the recurring client template must be supported by an actual request quote');
  results.push({case:'contrasting client directions',pass:true,issues:{conciseWords,detailedWords,templateQuote:detailed.repeatRequestQuote}});
  const target={...detailed.scenes[1],sceneId:detailed.scenes[1].sceneId||'scene-2',screenText:['Hồ sơ được duyệt tự động']};
  const replacement='Chỉ hoàn tất khi đủ tệp PDF và có xác nhận của người phê duyệt.';
  const edits=await withJob(id,run,()=>{
   console.log('LIVE CASE: correct one factual label without repainting');
   return reviseSceneFields([target],[{sceneId:target.sceneId,kind:'facts',component:'wording',reason:'The visible label Hồ sơ được duyệt tự động contradicts the supplied source. Replace only that screenText with exactly: '+replacement+' Keep narration, visual direction, backdrop and timing unchanged.'}],detailedBrief,[]);
  },AbortSignal.timeout(150000),'client-scoped-repair');
  profileOutputs.scopedRepair={input:target,edits};
  assert.equal(edits.length,1);assert.equal(edits[0].sceneId,target.sceneId);
  assert.deepEqual(Object.keys(edits[0].fields),['screenText']);
  assert.deepEqual(edits[0].fields.screenText,[replacement]);
  results.push({case:'one-scene wording repair',pass:true,issues:{sceneId:target.sceneId,changedFields:Object.keys(edits[0].fields)}});
 }
 const calls=await usage();
 assert.equal(calls.length,previous?previous.attempts.length+3:sourceOnly?1:profiles?5:2,'literal defects require no model; only unresolved expressions and the selected source QA call Gemini');
 await saveReport();
 console.log(profiles?'PASS real Gemini QA regressions, distinct client direction, requested template reuse and one-scene wording repair. Synthetic text fixtures only; no complete video was rendered.':sourceOnly?'PASS real Gemini source QA ignores unused platform captions.':'PASS real Gemini rejects both semantic defects, valid JSX formatting costs zero calls, and source QA ignores unused platform captions. Synthetic text fixtures only.');
}catch(error){await saveReport(error);throw error;}
finally{
 await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await db.end();
}
