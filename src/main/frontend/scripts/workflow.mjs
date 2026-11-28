import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('../../..'),base='http://127.0.0.1:3000',api='http://127.0.0.1:4000/api';
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']});
const page=await context.newPage();page.setDefaultTimeout(45000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
async function drag(locator,dx,dy=0){await locator.scrollIntoViewIfNeeded();const r=await locator.boundingBox();assert.ok(r);const x=r.x+r.width/2,y=r.y+r.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:6});await page.mouse.up();}
try{
 async function waitForDraft(format){
 const id=(await readFile(path.join(root,'target/hf-'+format+'-id.txt'),'utf8')).trim();
 for(let i=0;i<700;i++){const d=await (await fetch(api+'/drafts/'+id)).json();if(d.status==='failed')throw Error(d.error);if(d.status==='done'){assert.match(d.plan.engine,/agy/);for(const agent of ['FactExtractorAgent','CopywriterAgent','StoryboardAgent','QACriticAgent'])assert.ok(d.events.some(e=>e.agent===agent));await page.goto(base+'/drafts/'+id);await page.getByLabel('Caption',{exact:true}).waitFor();return d;}await new Promise(r=>setTimeout(r,1500));}throw Error('Hết thời gian chờ tạo');
 }
 let post=await waitForDraft('post');const postId=post.id;
 const title=post.versions[0].timeline.tracks.text.find(c=>c.role==='title');
 const label=page.frameLocator('.picture iframe').locator('#stage > div').filter({hasText:title.text}).first();await drag(label,18,-14);
 await page.getByLabel('Caption',{exact:true}).fill('Cà phê rang Mộc 85.000 đồng. Nhắn tin để tìm hiểu thêm.');
 await page.getByRole('button',{name:'Lưu phiên bản'}).click();await page.getByRole('button',{name:'Duyệt v2'}).click();
 await page.getByRole('button',{name:'Sao chép'}).click();
 assert.ok((await page.evaluate(()=>navigator.clipboard.readText())).includes('85.000'));
 const download=page.waitForEvent('download',{timeout:120000});await page.getByRole('button',{name:'Tải PNG'}).click();await (await download).saveAs(path.join(root,'target/ui-post.png'));
 post=await (await fetch(api+'/drafts/'+postId)).json();assert.notEqual(post.versions[0].timeline.tracks.text.find(c=>c.id===title.id).x,title.x);
 await page.locator('.picture').screenshot({path:path.join(root,'target/player-post.png')});
 await page.getByLabel('Vùng an toàn',{exact:true}).check();await page.locator('.safe').waitFor();
 console.log('PASS agy post, text drag, approve, copy, PNG');
 const generated=await waitForDraft('video');const id=generated.id;
 const before=await (await fetch(api+'/drafts/'+id)).json(),version=before.versions[0],t=version.timeline;
 const visual=page.locator('.hf-visual').first(),visualBox=page.locator('[data-clip="'+t.tracks.visual[0].id+'"]').locator('..'),initialCount=await page.locator('.hf-visual').count();await drag(visual,29);
 const start=Number(await page.getByLabel('Bắt đầu (frame)').inputValue());assert.ok(start>0);
 await drag(visualBox.locator('.timeline-editor-action-right-stretch'),-11);
 const len=Number(await page.getByLabel('Thời lượng (frame)').inputValue());assert.ok(len<t.tracks.visual[0].duration);
 await drag(visualBox.locator('.timeline-editor-action-left-stretch'),10);
 await page.getByLabel('Frame hiện tại').fill(String(start+Math.floor(len/2)));await page.getByRole('button',{name:'Tách tại con trỏ'}).click();
 assert.equal(await page.locator('.hf-visual').count(),initialCount+1);
 await page.getByRole('button',{name:'Đưa clip về sau'}).click();
 const voice=t.tracks.voice[0];await page.getByLabel('Lớp đang chọn',{exact:true}).selectOption(voice.id);
 await page.getByLabel('Lời đọc và phụ đề').fill('Mộc Studio mời bạn ghé thăm.');await page.getByLabel('Cách đọc riêng').fill('Mộc Xờ Tu Đi Ô mời bạn ghé thăm.');
 await page.getByRole('button',{name:'Tạo lại và nghe thử'}).click();await page.getByText('Đã cập nhật lời đọc và thời lượng.',{exact:false}).waitFor({timeout:90000});
 await page.getByRole('button',{name:'Lưu phiên bản'}).click();await page.getByRole('button',{name:'Duyệt v'+(version.number+1)}).click();
 const v=(await (await fetch(api+'/drafts/'+id)).json()).versions[0];assert.equal(!!v.approved,true);assert.equal(v.timeline.tracks.voice[0].spoken,'Mộc Xờ Tu Đi Ô mời bạn ghé thăm.');assert.ok(v.timeline.tracks.text.some(c=>c.text==='Mộc Studio mời bạn ghé thăm.'));
 const mp4=page.waitForEvent('download',{timeout:240000});await page.getByRole('button',{name:'Tải MP4'}).click();await (await mp4).saveAs(path.join(root,'target/ui-video.mp4'));
 console.log('PASS web timeline move, both trim handles, split, reorder, regenerate voice, sync subtitle, approve and download MP4');
 assert.deepEqual(errors,[]);await writeFile(path.join(root,'target/ui-post-id.txt'),postId);
}finally{await browser.close();}
