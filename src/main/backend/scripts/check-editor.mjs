import {studioFetch as fetch} from './studio-fetch.mjs';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const id=process.env.EDITOR_DRAFT_ID||process.argv[2];assert.ok(id,'Set EDITOR_DRAFT_ID or pass the existing draft ID.');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const url='http://127.0.0.1:3000/drafts/'+id;
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.getByRole('heading',{name:'Yêu cầu AI chỉnh sửa'}).waitFor();
 await page.frameLocator('iframe[title="Remotion Studio"]').locator('[data-stage]').waitFor();
 await page.frameLocator('iframe[title="Remotion Studio"]').locator('[data-stage]').evaluate(e=>{const rect=e.getBoundingClientRect();if(Math.abs(rect.width-innerWidth)>3||Math.abs(rect.height-innerHeight)>3)throw Error('Composition does not fit the preview viewport');});
 await page.getByRole('button',{name:'Phát bản xem trước'}).click();await page.getByRole('button',{name:'Tạm dừng',exact:true}).waitFor();
 const position=page.getByRole('slider',{name:'Vị trí phát'});
 await page.waitForFunction(()=>Number(document.querySelector('input[aria-label="Vị trí phát"]').value)>=8);
 await page.getByRole('button',{name:'Tạm dừng',exact:true}).click();
 const paused=Number(await position.inputValue());
 await page.frameLocator('iframe[title="Remotion Studio"]').locator('[data-stage]').click({position:{x:10,y:10}});
 await page.waitForFunction(n=>Number(document.querySelector('input[aria-label="Vị trí phát"]').value)>n+5,paused);
 await page.getByRole('button',{name:'Tạm dừng',exact:true}).click();
 await position.fill('180');
 await page.getByRole('textbox',{name:'Mô tả điều anh muốn thay đổi'}).fill('Đổi riêng màu tiêu đề cảnh 2 sang xanh ngọc, giữ nguyên lời đọc và các cảnh khác.');
 const draft=await (await fetch('http://127.0.0.1:4000/api/drafts/'+id)).json();
 const frames=await page.frameLocator('iframe[title="Remotion Studio"]').locator('[data-stage]').count();assert.equal(frames,1);
 assert.equal(await page.getByRole('button',{name:'Chỉnh bằng AI',exact:true}).isEnabled(),true);
 if(process.argv.includes('--edit')){
  await page.getByRole('button',{name:'Chỉnh bằng AI',exact:true}).click();let next,last='';const started=Date.now();
  while(Date.now()-started<1800000){next=await (await fetch('http://127.0.0.1:4000/api/drafts/'+draft.id)).json();if(next.stage!==last){console.log(next.stage);last=next.stage;}if(next.status==='failed')throw Error(next.error);if(next.status==='done'&&next.output.id!==draft.output.id)break;await page.waitForTimeout(3000);}
  assert.notEqual(next.output.id,draft.output.id,'Chat edit did not finish');
  assert.deepEqual(next.output.timeline.tracks.voice,draft.output.timeline.tracks.voice,'A color-only edit must not regenerate narration');
  for(let i=0;i<draft.output.timeline.tracks.visual.length;i++){if(i===1)assert.notEqual(next.output.timeline.tracks.visual[i].tsx,draft.output.timeline.tracks.visual[i].tsx);else assert.equal(next.output.timeline.tracks.visual[i].tsx,draft.output.timeline.tracks.visual[i].tsx,'Unrequested scene changed');}
  assert.equal(next.state.visualreview.pass,true);await page.getByRole('button',{name:'Chỉnh bằng AI',exact:true}).waitFor({state:'visible'});console.log('PASS real Chat-to-Edit modifies only scene 2, preserves all narration, and completes visual review');
 }
 await page.setViewportSize({width:390,height:844});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);assert.equal(overflow,false,'Editor overflows mobile viewport');
 assert.deepEqual(errors,[]);console.log('PASS editor preview, play/pause, seek, chat input, desktop/mobile layout; draft',draft.id);
}finally{await browser.close();}
