import {studioFetch as fetch} from './studio-fetch.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {access,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {db,storage} from '../src/config/db';

// Run after starting the production web and backend. Only UUID-owned fixtures
// are deleted. An optional chosen editor can be opened read-only for inspection.
const front='http://127.0.0.1:3000',api='http://127.0.0.1:4000';
const screenshots=await mkdtemp(path.join(os.tmpdir(),'studio-delete-ui-'));
try{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 for(const width of [1440,390]){
  const id=crypto.randomUUID(),title='Kiểm tra xóa bản nháp '+width;
  const workspace=path.resolve(storage,'roughcuts',id),upload=path.join(storage,'uploads','delete-ui-'+id+'.png');
  await mkdir(workspace,{recursive:true});await writeFile(path.join(workspace,'fixture.txt'),'Owned UI fixture');await writeFile(upload,'Owned source');
  await db.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto',?)",[id,title]);
  await db.query("INSERT INTO jobs(draft_id,status,stage,state,events) VALUES (?,'failed','Kiểm tra giao diện',JSON_OBJECT(),JSON_ARRAY())",[id]);
  await db.query("INSERT INTO sources(draft_id,kind,label,media) VALUES (?,'image','UI fixture',?)",[id,'/media/uploads/'+path.basename(upload)]);
  const page=await browser.newPage({viewport:{width,height:width===390?844:1000}}),errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(front+(width===390?'/drafts':'/drafts/'+id));
   const open=page.getByRole('button',{name:'Xóa bản nháp '+title,exact:true});
   await open.click();
   const modal=page.getByRole('dialog'),confirm=modal.getByRole('button',{name:'Xóa vĩnh viễn',exact:true});
   await confirm.waitFor();await page.waitForFunction(()=>!(document.querySelector('dialog[open] .delete-confirm') as HTMLButtonElement)?.disabled);
   assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Giữ bản nháp');
   const bounds=await modal.boundingBox(),height=width===390?844:1000;assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width&&bounds.y>=0&&bounds.y+bounds.height<=height);
   assert.ok(Math.abs(bounds.x+bounds.width/2-width/2)<2&&Math.abs(bounds.y+bounds.height/2-height/2)<2,'confirmation should be centered inside the viewport');
   await page.screenshot({path:path.join(screenshots,'confirm-'+width+'.png')});
   await page.keyboard.press('Escape');assert.equal(await modal.isVisible(),false);
   assert.equal((await fetch(api+'/api/drafts/'+id)).status,200);await access(upload);await access(workspace);
   await open.click();
   let inject=true;
   await page.route('**/api/drafts/'+id,async route=>{
    if(inject&&route.request().method()==='DELETE'){inject=false;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Kiểm tra lỗi dọn file; hãy thử lại.'})});}
    else await route.continue();
   });
   await confirm.click();await modal.getByRole('alert').waitFor();assert.equal(await modal.isVisible(),true);
   assert.equal((await fetch(api+'/api/drafts/'+id)).status,200);
   const response=page.waitForResponse(r=>r.url().endsWith('/api/drafts/'+id)&&r.request().method()==='DELETE'&&r.status()===200);
   await confirm.click();await response;
   if(width===1440)await page.waitForURL(front+'/drafts');else await open.waitFor({state:'detached'});
   assert.equal((await fetch(api+'/api/drafts/'+id)).status,404);
   await assert.rejects(access(upload),{code:'ENOENT'});await assert.rejects(access(workspace),{code:'ENOENT'});
   for(const table of ['drafts','sources','jobs']){const [rows]=await db.query<any[]>('SELECT COUNT(*) n FROM '+table+' WHERE '+(table==='drafts'?'id':'draft_id')+'=?',[id]);assert.equal(rows[0].n,0);}
   assert.deepEqual(errors,[]);
  }finally{
   await page.close();
   for(const table of ['sources','jobs','drafts'])await db.query('DELETE FROM '+table+' WHERE '+(table==='drafts'?'id':'draft_id')+'=?',[id]);
   assert.equal(path.dirname(workspace),path.resolve(storage,'roughcuts'));await rm(workspace,{recursive:true,force:true});await rm(upload,{force:true});
  }
 }
 const preview=process.env.DELETE_UI_PREVIEW_DRAFT;
 if(preview){
  assert.match(preview,/^[a-f0-9-]{36}$/i);
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.goto(front+'/drafts/'+preview);
  await page.getByRole('button',{name:'Xóa bản nháp',exact:false}).waitFor();
  await page.screenshot({path:path.join(screenshots,'editor.png')});await page.close();
 }
 console.log('PASS real web/API deletion at 1440 and 390 px: safe initial focus, Escape preserves data, 503 retains dialog/data, retry removes fixture files and SQL rows. Optional editor preview is read-only.');
}finally{await browser.close();}
}finally{try{await rm(screenshots,{recursive:true,force:true});}finally{await db.end();}}
