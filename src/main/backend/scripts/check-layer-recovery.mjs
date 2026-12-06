import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
// This fixture owns every API response; no existing project supplies test data.
const id=crypto.randomUUID(),fixture={created:new Date().toISOString(),skill:null,channelProfile:null,brand:{name:'Fixture',color:'#111522',voice:'windows-vi-VN',dictionary:{},tone:'',template:'auto',contact:'',preferred:'',avoid:'',logo:''}};
const text={id:'fixture-title',scene:'fixture',label:'Tiêu đề',role:'title',text:'Trước khi sửa',start:0,duration:60,offset:0,size:55};
const timeline={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#111522',tracks:{visual:[{id:'fixture-visual',scene:'fixture',label:'Nền',start:0,duration:60,offset:0}],text:[text],voice:[],music:[]}};
Object.assign(fixture,{id,format:'video',channel:'TikTok',template:'auto',status:'done',stage:'Sẵn sàng',progress:100,state:{},events:[],sources:[],plan:null,published:null,publishing:null,output:{id:100,number:1,caption:'Caption đã lưu',timeline,approved:0,created:new Date().toISOString()}});
let captured,capturedChat,resolveRequest,stopCalls=0,stallPoll=false,stalledPolls=0;const requested=new Promise(resolve=>resolveRequest=resolve);
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1400,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/drafts/'+id+'**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/chat-edit')){capturedChat=route.request().postDataJSON();await route.fulfill({status:202,json:{...fixture,status:'queued'}});return;}
  if(url.pathname.endsWith('/stop')){stopCalls++;fixture.status='failed';fixture.state.stopreason='paused';await route.fulfill({json:fixture});return;}
  if(url.pathname.endsWith('/layer-edit')){
   captured=route.request().postDataJSON();
   fixture.state.layeredit={request:captured,status:'queued'};
   await route.abort('connectionreset');resolveRequest();return;
  }
  if(stallPoll&&route.request().method()==='GET'&&url.pathname==='/api/drafts/'+id){
   stallPoll=false;stalledPolls++;
   // Leave one response pending: the browser must abort its own fetch deadline,
   // then recover by polling again without resubmitting an editing request.
   return;
  }
  const body=/\/(publication|revisions)$/.test(url.pathname)?[]:url.pathname.endsWith('/status')?{revision:fixture.output.id,approved:false,status:fixture.status,published:null,publishing:null,jobRun:`${fixture.state.run||''}:${fixture.state.dispatchrun||''}`,layerEdit:fixture.state.layeredit?fixture.state.layeredit.request.requestId+':'+fixture.state.layeredit.status:null}:fixture;
  await route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
 });
 const open=async()=>{await page.goto('http://127.0.0.1:3000/drafts/'+id);await page.getByLabel('Muốn thay đổi gì ở lớp này?').waitFor();};
 await open();await page.getByLabel('Caption',{exact:true}).fill('Caption chưa lưu');
 await page.getByLabel('Muốn thay đổi gì ở lớp này?').fill('Làm tiêu đề rõ hơn');
 await page.getByRole('button',{name:'Sửa riêng lớp này',exact:true}).click();
 await Promise.race([requested,new Promise((_,reject)=>{const timeout=setTimeout(()=>reject(Error('No layer request received: '+JSON.stringify(errors))),12000);timeout.unref();})]);
 assert.equal(captured.expectedRevision,100);assert.equal(captured.clip.id,text.id);assert.equal(captured.caption,'Caption chưa lưu');assert.ok(captured.requestId);
 // Complete between polls: revision and overall status both stay unchanged.
 fixture.state.layeredit.status='done';fixture.state.layeredit.result={clipId:text.id,track:'text',patch:{text:'Sau khi sửa',size:72}};
 await page.getByRole('status').filter({hasText:'Đã lấy kết quả sửa lớp'}).waitFor({timeout:15000});
 assert.equal(await page.getByLabel('Nội dung lớp',{exact:true}).inputValue(),'Sau khi sửa');
 fixture.status='running';fixture.state.layeredit.status='queued';fixture.state.heartbeat=Date.now();fixture.state.activity={label:'Đang đối chiếu nội dung lớp Tiêu đề',status:'running',started:Date.now(),activeCount:1};
 await open();const layerProgress=page.locator('.chat-edit .job-live');await layerProgress.waitFor();
 assert.match(await layerProgress.innerText(),/Lớp đang sửa: Tiêu đề/);assert.match(await layerProgress.innerText(),/Đang đối chiếu nội dung lớp Tiêu đề/);
 assert.equal(await page.getByRole('button',{name:'Dừng và giữ bản đang sửa'}).count(),1);
 fixture.status='done';fixture.state.layeredit.status='done';delete fixture.state.activity;
 await open();await page.getByRole('button',{name:'Mở bản sửa đã lưu'}).waitFor();
 assert.equal(await page.getByLabel('Nội dung lớp',{exact:true}).inputValue(),'Trước khi sửa','reload offers recovery without silently replacing the saved version');
 await page.getByRole('button',{name:'Mở bản sửa đã lưu'}).click();
 assert.equal(await page.getByLabel('Nội dung lớp',{exact:true}).inputValue(),'Sau khi sửa');assert.equal(await page.getByLabel('Caption',{exact:true}).inputValue(),'Caption chưa lưu');
 fixture.output.id=101;fixture.output.timeline.tracks.text[0].text='Phiên bản mới';
 await open();assert.equal(await page.getByRole('button',{name:'Mở bản sửa đã lưu'}).count(),0);assert.equal(await page.getByLabel('Nội dung lớp',{exact:true}).inputValue(),'Phiên bản mới');
 await page.getByLabel('Chỉ sửa cảnh đang chọn',{exact:false}).check();await page.getByLabel('Mô tả điều anh muốn thay đổi').fill('Fixture scoped request');
 const scopedResponse=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/chat-edit'));await page.getByRole('button',{name:'Chỉnh bằng AI',exact:true}).click();await scopedResponse;assert.deepEqual(capturedChat.targetScenes,['fixture']);
 fixture.status='running';fixture.state.request={instruction:'Fixture',targetScenes:['fixture']};fixture.state.heartbeat=Date.now();fixture.stage='QA chữ bản vá chỉnh sửa';
 fixture.events=Array.from({length:40},(_,i)=>({agent:'n8n',message:'Kiểm tra cảnh '+i+' · '+('Chi tiết kỹ thuật dài. '.repeat(40)),created:new Date(Date.now()-i*1000).toISOString()}));
 fixture.state.dispatchrun='fixture-dispatch';fixture.state.dispatched=Date.now()-120000;
 fixture.events[0].modelUsage={dispatch:'fixture-dispatch',started:Date.now()-10000,outcome:'success'};
 fixture.events[1].modelUsage={dispatch:'older-dispatch',started:Date.now()-130000,outcome:'success'};
 fixture.state.agents={fixture:{id:'fixture',model:'fixture-model',phase:'working',started:Date.now()-100000,lastSignal:Date.now()-40000,deadlineAt:Date.now()+300000,filesRead:3,imagesRead:4}};
 fixture.state.repairs={rounds:[{findings:{issues:[{scene:1,blocking:true,reason:'Bảng cần khớp hàng đợi'}]}}]};
 await open();const log=page.getByRole('region',{name:'Nhật ký xử lý'});await log.waitFor();
 assert.match(await page.locator('.chat-edit .job-live').innerText(),/Giới hạn cảnh: Nền/);
 assert.equal(await log.locator('ol>li').count(),5,'show a short recent history');
 assert.match(await log.innerText(),/AI đang xử lý.*fixture-model/);assert.match(await log.innerText(),/Đã đọc 3 tệp, 4 ảnh/);
 assert.match(await log.innerText(),/AI: 1 lượt kết thúc/,'current execution counts exclude earlier attempts');
 assert.match(await log.innerText(),/Bảng cần khớp hàng đợi/);
 const technical=log.locator('details').filter({has:page.locator('summary',{hasText:'Chi tiết kỹ thuật'})}).first();assert.equal(await technical.getAttribute('open'),null);
 await technical.locator('summary').first().focus();await page.keyboard.press('Space');assert.notEqual(await technical.getAttribute('open'),null);
 await page.waitForFunction(()=>{const el=document.querySelector('.technical-log');return el&&getComputedStyle(el).maxHeight==='320px';},{},{timeout:10000});
 assert.equal(await log.locator('.technical-log').evaluate(el=>getComputedStyle(el).maxHeight),'320px','the expanded technical history remains bounded');
 assert.equal(await log.locator('.technical-log>details').count(),20);await log.getByRole('button',{name:'Xem 20 bản ghi trước'}).click();assert.equal(await log.locator('.technical-log>details').count(),40);
 await page.setViewportSize({width:420,height:900});const bounds=await log.boundingBox();assert.ok(bounds.width<=420);assert.ok(await log.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'logs must not overflow on mobile');
 if(process.env.PROGRESS_SCREENSHOT)await log.screenshot({path:process.env.PROGRESS_SCREENSHOT});
 fixture.state.visualreview={pass:true,issues:[]};await open();assert.equal(await page.locator('.production-log .qa-findings').count(),0,'resolved findings from older rounds must disappear');
 stallPoll=true;
 const connectionAlert=page.getByRole('alert').filter({hasText:'Không lấy được tiến độ từ Studio'});
 await connectionAlert.waitFor({timeout:18000});assert.match(await connectionAlert.innerText(),/kết nối quá 10 giây/);
 assert.equal(stalledPolls,1);assert.equal(stopCalls,0);assert.equal(fixture.status,'running');
 await connectionAlert.waitFor({state:'hidden',timeout:10000});assert.equal(await page.getByRole('button',{name:'Dừng và giữ bản đang sửa'}).count(),1);
 await page.getByRole('button',{name:'Dừng và giữ bản đang sửa'}).click();await page.getByRole('button',{name:'Tiếp tục từ bước đã dừng'}).waitFor();assert.equal(stopCalls,1);assert.equal(await page.locator('.production-log .agent-signal').count(),0);
 fixture.state.run='same-run';fixture.state.dispatchrun='first-attempt';fixture.error='Fixture first failure';await open();
 await page.getByRole('alert').filter({hasText:'Fixture first failure'}).waitFor();
 // Another screen retries and fails entirely between two polls: no revision or
 // overall-status change, but the editor must still discover the new attempt.
 fixture.state.dispatchrun='second-attempt';fixture.error='Fixture latest failure';
 await page.getByRole('alert').filter({hasText:'Fixture latest failure'}).waitFor({timeout:12000});
 assert.equal(await page.getByRole('alert').filter({hasText:'Fixture first failure'}).count(),0);
 let boardRequests=0;
 const board={items:[],total:0,page:1,pageSize:30,counts:Object.fromEntries(['queued','working','render-waiting','rendering','ready','attention','paused','completed'].map(k=>[k,0])),render:{limit:1,active:null,waiting:[]},updatedAt:Date.now()};
 await page.route('**/api/production?**',async route=>{boardRequests++;if(boardRequests===1)return;await route.fulfill({json:board});});
 await page.goto('http://127.0.0.1:3000/production');
 const boardError=page.getByRole('alert').filter({hasText:'Không cập nhật được bảng'});
 await boardError.waitFor({timeout:18000});
 await page.getByRole('heading',{name:'Chưa có video phù hợp'}).waitFor({timeout:10000});
 assert.equal(await boardError.count(),0);assert.ok(boardRequests>=2,'the board recovers after its timed-out request even with a caller-supplied cancellation signal');
 let listRequests=0,stallList=true;const heldLists=[];
 const listItem={...fixture,title:'Fixture draft list',status:'done',stage:'Fixture latest stage'};
 await page.route('**/api/drafts',async route=>{listRequests++;if(stallList){heldLists.push(route);return;}await route.fulfill({json:[listItem]});});
 await page.goto('http://127.0.0.1:3000/drafts');
 await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='Bản nháp');
 await page.waitForTimeout(4700);
 const activeLists=heldLists.filter(route=>!route.request().failure());
 assert.equal(activeLists.length,1,'a slow draft-list read cannot overlap subsequent polling requests; development StrictMode may have already cancelled a first mount');
 stallList=false;await activeLists[0].fulfill({json:[]});await page.getByText('Fixture latest stage',{exact:true}).waitFor({timeout:6000});
 assert.deepEqual(errors,[]);
 console.log('PASS rendered editor and production board: disconnected submit, fast completion discovery, reload recovery, stale-version protection, failed-to-failed retries discovered between polls, and stalled responses aborting after 10s and reconnecting without resubmitting work. All fixture API requests were intercepted.');
}finally{await browser.close();}
