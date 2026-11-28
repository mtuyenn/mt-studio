import {chromium} from '@playwright/test';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('Console:',m.text().slice(0,220));});
const base='http://127.0.0.1:3000',out=path.resolve('../../../target');
try{
 await page.goto(base);await page.getByText('Đã kết nối').waitFor();await page.waitForTimeout(900);await page.screenshot({path:path.join(out,'studio-desktop.png')});
 await page.getByRole('button',{name:'Phát bản xem trước'}).click();await page.waitForTimeout(1200);await page.getByRole('button',{name:'Tạm dừng'}).click();
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(220);await page.screenshot({path:path.join(out,'studio-mobile.png')});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Mobile overflow');
 await page.getByRole('button',{name:'Mở điều hướng'}).click();await page.getByRole('link',{name:'Hồ sơ thương hiệu'}).click();await page.getByRole('heading',{name:'Hồ sơ thương hiệu'}).waitFor();
 await page.goto(base+'/templates');await page.getByRole('link',{name:'Dùng mẫu này'}).last().click();await page.locator('.tile-main[aria-pressed="true"]').filter({hasText:'Kinetic Typography Pro'}).waitFor();
 await page.setViewportSize({width:1440,height:1000});
 const id=await readFile(path.join(out,'video-id.txt'),'utf8');await page.goto(base+'/drafts/'+id);
 await page.getByRole('heading',{name:'Thuộc tính lớp'}).waitFor();const visual=page.locator('.hf-visual').first();await visual.click();await page.frameLocator('.picture iframe').locator('#stage img:visible').first().waitFor();await page.getByLabel('Vùng an toàn',{exact:true}).check();await page.locator('.timeline').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'studio-timeline.png')});
 if(errors.length)throw Error(errors.join('\n'));console.log('PASS Studio desktop/mobile, navigation, models, playback, timeline.');
}finally{await browser.close();}
