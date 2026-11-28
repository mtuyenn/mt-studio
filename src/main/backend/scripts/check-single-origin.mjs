import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:3000';const id=(await readFile('../../../target/remotion-smoke-id.txt','utf8')).trim();
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const page=await browser.newPage({viewport:{width:1440,height:1000}});const requests=[];page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
 await page.goto(origin+'/integrations');await page.getByText('Sẵn sàng tạo và chỉnh sửa video',{exact:true}).waitFor();await page.screenshot({path:'../../../target/single-origin.png',fullPage:true});
 await page.goto(origin+'/drafts/'+id);await page.frameLocator('iframe[title="Remotion Studio"]').locator('[data-stage]').waitFor();await page.getByRole('button',{name:'Phát bản xem trước'}).click();await page.getByRole('button',{name:'Tạm dừng',exact:true}).waitFor();
 const data=await (await page.request.get(origin+'/api/drafts/'+id)).json();const media=data.output.timeline.tracks.voice[0].media;const response=await page.request.get(origin+media,{headers:{Range:'bytes=0-127'}});assert.equal(response.status(),206);assert.equal((await response.body()).length,128);
 assert.ok(requests.some(u=>u.includes('/api/integrations')));assert.ok(requests.some(u=>u.includes('/api/drafts/'+id)));assert.ok(requests.some(u=>u.includes('/studio/player.js')));assert.ok(requests.some(u=>u.includes('/media/')));
 assert.deepEqual([...new Set(requests.map(u=>new URL(u).origin))],[origin]);console.log('PASS web, API, preview, fonts, playback and media range requests use one browser origin');
}finally{await browser.close();}
