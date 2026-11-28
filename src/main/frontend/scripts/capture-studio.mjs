import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {mkdir} from 'node:fs/promises';

const id=process.argv[2];
if (!id) throw Error('Truyền mã bản nháp video đã tạo để chụp Editor và Timeline.');
const output=path.resolve(import.meta.dirname,'../../../../target/pro-studio');
await mkdir(output,{recursive:true});
const routes={create:'/',brand:'/brand',editor:'/drafts/'+encodeURIComponent(id)};
const browser=await chromium.launch({channel:'chrome'});
try {
 const page=await browser.newPage({deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 for(const [device,viewport] of Object.entries({desktop:{width:1536,height:990},mobile:{width:390,height:844}})){
  await page.setViewportSize(viewport);
  for(const [name,route] of Object.entries(routes)){
   await page.goto('http://127.0.0.1:3000'+route);
   if(name!=='create')await page.locator('iframe').first().waitFor();
   await page.waitForLoadState('networkidle');
   await page.evaluate(()=>document.fonts.ready);
   for(const frame of page.frames().filter(f=>f.parentFrame())){
    await frame.waitForFunction(()=>window.studio && (document.querySelector('#stage>div') || document.querySelector('iframe')));
    await frame.evaluate(()=>window.studio.ready());
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Tràn ngang '+device+' '+name);
   const file=name+(device==='mobile'?'-mobile':'')+'.png';
   await page.screenshot({path:path.join(output,file),fullPage:true});
   if(device==='desktop'&&name==='editor')await page.locator('.timeline').screenshot({path:path.join(output,'timeline.png')});
  }
 }
 assert.deepEqual(errors,[]);
 console.log('Đã kiểm tra và chụp Studio tại '+output);
}finally{await browser.close();}
