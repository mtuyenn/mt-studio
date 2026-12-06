import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const require=createRequire(new URL('../../backend/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const target=await mkdtemp(path.join(os.tmpdir(),'studio-telegram-ui-'));
try{
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage(),failures=[];
 page.on('pageerror',e=>failures.push(e.message));
 await page.goto('http://127.0.0.1:3000/telegram');
 const sync=page.getByRole('button',{name:'Lấy đơn từ Telegram',exact:true});await sync.waitFor();await sync.click();
 await page.getByRole('status').filter({hasText:'Đã lấy đơn và cập nhật dữ liệu Telegram.'}).waitFor();
 await page.screenshot({path:path.join(target,'telegram-connection-desktop.png'),fullPage:true});
 await page.getByRole('button',{name:'Khách hàng',exact:true}).click();
 await page.getByRole('heading',{name:'Khách đã liên hệ qua bot',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Cấp quyền',exact:true}).count(),0,'open intake has no customer approval action');
 await page.getByRole('button',{name:'Đơn yêu cầu',exact:true}).click();
 await page.getByRole('button',{name:'Mật khẩu VPS',exact:true}).click();
 await page.getByRole('dialog',{name:'Lấy đơn về MT Studio'}).waitFor();
 const input=page.getByLabel('Mật khẩu VPS',{exact:true});await input.fill('cancelled-ui-fixture');await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Mật khẩu VPS',exact:true}).click();assert.equal(await input.inputValue(),'','cancel clears the password from the form');
 await page.screenshot({path:path.join(target,'telegram-connection-dialog.png')});await page.keyboard.press('Escape');
 await page.route('**/api/telegram/connection',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'VPS đang mất kết nối. Thử lấy đơn lại.'})}));
 await sync.click();await page.getByRole('alert').filter({hasText:'VPS đang mất kết nối'}).waitFor();
 await page.unroute('**/api/telegram/connection');await sync.click();await page.getByRole('status').filter({hasText:'Đã lấy đơn và cập nhật dữ liệu Telegram.'}).waitFor();
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),phone=await mobile.newPage();
 await phone.goto('http://127.0.0.1:3000/telegram');await phone.getByRole('button',{name:'Lấy đơn từ Telegram',exact:true}).waitFor();
 assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile page has no horizontal overflow');
 await phone.screenshot({path:path.join(target,'telegram-connection-mobile.png'),fullPage:true});
 await phone.getByRole('button',{name:'Mật khẩu VPS',exact:true}).click();await phone.getByRole('dialog').waitFor();
 const box=await phone.getByRole('dialog').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390,'dialog stays within the phone viewport');await phone.screenshot({path:path.join(target,'telegram-connection-mobile-dialog.png')});await phone.keyboard.press('Escape');
 assert.deepEqual(failures,[],'no runtime page errors');
 console.log('PASS Telegram web: real sync button against VPS, password modal/cancel clearing, failure/retry states, desktop 1440px/mobile 390px and phone dialog bounds. Browser is headless and isolated from user Chrome.');
}finally{await browser.close();}
}finally{await rm(target,{recursive:true,force:true});}
