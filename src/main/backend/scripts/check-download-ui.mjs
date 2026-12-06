import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const base=process.env.STUDIO_TEST_WEB||'http://127.0.0.1:3000',id=crypto.randomUUID();
const timeline={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#111522',tracks:{visual:[{id:'visual',scene:'one',label:'Fixture',start:0,duration:30,offset:0}],voice:[],music:[],text:[]}};
const fixture={id,status:'done',stage:'Sẵn sàng',progress:100,format:'video',channel:'TikTok',template:'auto',created:new Date().toISOString(),sources:[],events:[],state:{},plan:null,skill:null,channelProfile:null,published:null,publishing:null,brand:{name:'Fixture',color:'#111522',voice:'windows-vi-VN',dictionary:{}},output:{id:100,number:2,approved:0,caption:'Fixture',timeline}};
const bytes=Buffer.from('fixture download bytes');let state='queued',release,fail=false;
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const page=await browser.newPage({acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/drafts/'+id+'**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/export-status')){assert.equal(url.searchParams.get('expectedRevision'),'100');return route.fulfill({json:{revision:100,state,position:state==='queued'?2:null,startedAt:state==='rendering'?Date.now()-1000:null,enqueuedAt:Date.now()-2000}});}
  if(url.pathname.endsWith('/export')){assert.equal(url.searchParams.get('expectedRevision'),'100');if(fail)return route.fulfill({status:500,json:{error:'Fixture export failure'}});await new Promise(resolve=>{release=resolve;});return route.fulfill({contentType:'video/mp4',body:bytes});}
  if(/\/(revisions|publication)$/.test(url.pathname))return route.fulfill({json:[]});
  if(url.pathname.endsWith('/status'))return route.fulfill({json:{revision:100,approved:false,status:'done',published:null,publishing:null,layerEdit:null,jobRun:':'}});
  return route.fulfill({json:fixture});
 });
 await page.goto(base+'/drafts/'+id);const button=page.getByRole('button',{name:'Tải MP4',exact:true});await button.waitFor();
 const downloaded=page.waitForEvent('download');await button.click();
 await page.getByRole('status').filter({hasText:'vị trí 2'}).waitFor();
 state='rendering';await page.getByRole('status').filter({hasText:'Đang dựng MP4 từ bản đã lưu'}).waitFor();
 state='ready';assert.ok(release);release();const file=await downloaded;
 assert.equal(file.suggestedFilename(),'studio-'+id.slice(0,8)+'.mp4');assert.deepEqual(await readFile(await file.path()),bytes);
 await button.waitFor();assert.equal(await button.isEnabled(),true);
 fail=true;await button.click();await page.getByRole('alert').filter({hasText:'Fixture export failure'}).waitFor();assert.equal(await button.isEnabled(),true);
 assert.deepEqual(errors,[]);
 console.log('PASS rendered download: queued/rendering status, exact saved revision, automatic browser download with exact bytes, and server failure restores controls. Fixture API only; no project or AI mutation.');
}finally{await browser.close();}
