import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../../../..');
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 const page=await browser.newPage();
 for(const format of ['post','video']){
  await page.goto('http://127.0.0.1:3000');
  await page.getByLabel('Nội dung và yêu cầu').fill('Cà phê rang Mộc. Giá 85.000 đồng một gói. Khách có thể nhắn tin để đặt hàng.');
  await page.locator('input[type=file]').setInputFiles(path.join(root,'storage/templates/coffee-art.jpg'));
  await page.getByRole('button',{name:format==='post'?'Bài viết':'Video ngắn',exact:true}).click();
  if(format==='video'){
   await page.getByLabel('Chủ đề video').fill('Giới thiệu cà phê rang Mộc');
   await page.getByRole('button',{name:'TikTok'}).click();
  }
  await page.getByRole('button',{name:format==='post'?'Tạo bài viết':'Tạo video',exact:true}).click();
  await page.waitForURL('**/drafts/*');
  const id=page.url().split('/').pop();await writeFile(path.join(root,'target/hf-'+format+'-id.txt'),id);console.log(format,id);
 }
}finally{await browser.close();}
