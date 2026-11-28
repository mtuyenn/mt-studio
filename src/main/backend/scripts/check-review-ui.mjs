import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import path from 'node:path';
const api='http://127.0.0.1:4000',front='http://127.0.0.1:3000';
const original=await fetch(api+'/api/drafts/15ed6ce2-cb6b-4cca-aef1-944775fb7805').then(r=>r.json());
const id=crypto.randomUUID();
let fixture={...original,id,status:'failed'};
assert.ok(fixture.state.currentcut?.timeline&&fixture.output,'Requires the retained cut and prior saved output for this UI regression');
let captured;
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1400,height:1050}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/drafts/'+id+'**',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname.endsWith('/chat-edit')){
   captured=request.postDataJSON();
   fixture={...fixture,status:'queued',stage:'Fixture queued',state:{...fixture.state,activity:undefined}};
   await route.fulfill({status:202,contentType:'application/json',headers:{'Access-Control-Allow-Origin':front},body:JSON.stringify(fixture)});return;
  }
  await route.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':front},body:JSON.stringify(fixture)});
 });
 await page.goto(front+'/drafts/'+id);
 await page.getByRole('heading',{name:'Yêu cầu AI chỉnh sửa'}).waitFor();
 await page.getByText('Bản nháp đã dựng và đang chờ xem lại.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Tiếp tục từ bước lỗi'}).count(),0);
 assert.equal(await page.locator('.chat-edit .error').count(),0,'review findings must not become a giant server-error banner');
 const findings=page.locator('section[aria-label="Bản cắt hiện tại"] details');
 assert.equal(await findings.getAttribute('open'),null);
 const playback=await page.locator('section[aria-label="Bản cắt hiện tại"] video').evaluate(async video=>{
  video.muted=true;await video.play();
  await new Promise(resolve=>setTimeout(resolve,450));video.pause();
  return {time:video.currentTime,error:video.error?.message};
 });
 assert.ok(playback.time>0);assert.equal(playback.error,undefined);
 await page.screenshot({path:path.resolve('../../../storage/runtime/review-state-desktop.png'),fullPage:false});
 await page.setViewportSize({width:900,height:1000});
 const bounds=await page.locator('.chat-edit').boundingBox();assert.ok(bounds&&bounds.width<=900);
 await page.screenshot({path:path.resolve('../../../storage/runtime/review-state-narrow.png'),fullPage:false});
 await page.getByLabel('Mô tả điều anh muốn thay đổi').fill('Fixture UI request, not sent to the live backend');
 await page.getByRole('button',{name:'Chỉnh bằng AI',exact:true}).click();
 await page.getByRole('button',{name:'Đang chỉnh sửa…'}).waitFor();
 assert.ok(captured);assert.equal(captured.expectedRevision,original.output.id);
 assert.deepEqual(captured.timeline,original.state.currentcut.timeline,'editing must start from the retained current cut, not the superseded saved output');
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS desktop/narrow review state, collapsed technical findings, no exhausted retry button, and latest retained timeline in edit request. All edit requests were intercepted; no live job or Gemini call was created.');
}finally{await browser.close();}
