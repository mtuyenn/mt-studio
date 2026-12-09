import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium} from 'playwright-core';
import {transform} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
const id=crypto.randomUUID(),attemptId=crypto.randomUUID();let revision=42,approved=true,attemptStatus='uncertain',restores=0,resolutions=0;
const tsx=`import {AbsoluteFill} from 'remotion';import {useEffect} from 'react';export default function Scene(){useEffect(()=>{let denied=false;try{void parent.document.body;}catch{denied=true;}globalThis.fetch('/api/integrations').then(()=>parent.postMessage({audit:true,parentDenied:denied,networkDenied:false},'*')).catch(()=>parent.postMessage({audit:true,parentDenied:denied,networkDenied:true},'*'));},[]);return <AbsoluteFill style={{background:'#336699',color:'white',justifyContent:'center',alignItems:'center'}}>Isolated scene</AbsoluteFill>}`;
const code=(await transform(tsx,{loader:'tsx',format:'cjs',jsx:'automatic'})).code;
const timeline={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#336699',tracks:{visual:[{id:'v',scene:'s',label:'Fixture',start:0,duration:30,offset:0,tsx,code}],text:[],voice:[],music:[]}};
const detail=()=>({id,format:'video',channel:'TikTok',template:'auto',created:new Date().toISOString(),status:'done',progress:100,stage:'Fixture',sources:[],events:[],state:{},plan:null,skill:null,channelProfile:null,published:null,publishing:attemptStatus==='failed'?null:[{revision,attemptId,status:attemptStatus}],brand:{name:'Fixture',color:'#336699',voice:'windows-vi-VN',dictionary:{}},output:{id:revision,number:1,approved,caption:'Safety fixture',timeline,created:new Date().toISOString()}});
const directory=await mkdtemp(path.join(os.tmpdir(),'studio-safety-ui-'));let browser,trapped=0;const trap=createServer((req,res)=>{trapped++;res.end('unexpected')});
try{
 await new Promise(r=>trap.listen(0,'127.0.0.1',r));browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 if(process.env.STUDIO_KEEP_UI_PROOF==='1')console.log('UI_PROOF_DIRECTORY='+directory);
 assert.equal((await fetch('http://127.0.0.1:4000/api/drafts')).status,401,'direct administrative API requires the private key');
 assert.equal((await fetch('http://127.0.0.1:3000/api/drafts')).status,200,'local web proxy authenticates server-side');
 assert.equal((await fetch('http://127.0.0.1:3000/api/drafts',{method:'POST',headers:{Origin:'null','Content-Type':'application/json'},body:'{}'})).status,403,'opaque scene cannot mutate through the administrator proxy');
 const playerPolicy=(await fetch('http://127.0.0.1:3000/studio/player')).headers.get('content-security-policy');assert.ok(playerPolicy.includes('sandbox allow-scripts')&&playerPolicy.includes("default-src 'none'"),'proxy preserves the stricter child policy');
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(30000);
 await page.addInitScript(()=>{window.addEventListener('message',e=>{if(e.data?.audit)window.__audit={...e.data,origin:e.origin};});});
 await page.route('**/api/drafts/'+id+'**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/resolve')){assert.equal(route.request().postDataJSON().outcome,'not-created');resolutions++;attemptStatus='failed';return route.fulfill({json:{ok:true}});}
  if(url.pathname.endsWith('/restore')){assert.equal(route.request().postDataJSON().expectedRevision,42);restores++;revision=43;approved=false;return route.fulfill({json:detail()});}
  assert.equal(route.request().method(),'GET');
  if(url.pathname.endsWith('/status'))return route.fulfill({json:{revision,approved,status:'done',published:null,publishing:detail().publishing}});
  if(url.pathname.endsWith('/revisions'))return route.fulfill({json:[{revision:41,created:'2026-12-04T00:00:00Z'}]});
  if(url.pathname.endsWith('/publication'))return route.fulfill({json:{enabled:false,profileId:null,accounts:[],attempts:[{id:attemptId,revision:42,accountId:null,accountName:'Safety fixture',platform:'tiktok',scheduledAt:null,caption:'',postId:null,url:null,status:attemptStatus,canRetry:attemptStatus==='failed',created:new Date().toISOString(),error:'Chưa xác định kết quả gửi thử.'}]}});
  return route.fulfill({json:detail()});
 });
 await page.goto('http://127.0.0.1:3000/drafts/'+id);await page.getByRole('heading',{name:'Cần kiểm tra kết quả đăng'}).waitFor();
 await page.waitForFunction(()=>window.__audit?.parentDenied&&window.__audit?.networkDenied);assert.equal((await page.evaluate(()=>window.__audit)).origin,'null');
 await page.frameLocator('iframe[title="Remotion Studio"]').getByText('Isolated scene',{exact:true}).waitFor();
 const retry=page.getByRole('button',{name:'Xác nhận chưa tạo, cho phép gửi lại'});assert.equal(await retry.isDisabled(),true);
 await page.getByRole('checkbox',{name:'Tôi đã kiểm tra Buffer và chắc chắn yêu cầu này chưa tạo lịch/bài.'}).check();await retry.click();assert.equal(resolutions,1);
 await page.getByText('Lịch sử phiên bản dự án',{exact:true}).click();await page.getByLabel('Phiên bản đã lưu').selectOption('41');
 // Wait for the publication status heartbeat to release the restored head.
 const restore=page.getByRole('button',{name:'Khôi phục thành bản mới'});await restore.waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Khôi phục thành bản mới'&&!b.disabled));await restore.click();assert.equal(restores,1);await page.locator('.nle-title .pending').waitFor();
 for(const width of [1440,390]){await page.setViewportSize({width,height:1000});await page.screenshot({path:path.join(directory,'safety-'+width+'.png'),fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page-wide horizontal clipping');}
 const child=page.frames().find(frame=>frame.url().includes('/studio/player'));await child.evaluate(url=>{location.href=url;},'http://127.0.0.1:'+trap.address().port+'/would-exfiltrate').catch(()=>{});await page.waitForTimeout(100);assert.equal(trapped,0,'parent CSP blocks child navigation outside the player');
 console.log('PASS real local admin protection, opaque preview with parent/network denial and rendered scene, explicit publication reconciliation, revision restoration, and 1440/390px layouts. All writes intercepted for one synthetic draft.');
 if(process.env.STUDIO_KEEP_UI_PROOF==='1')console.log('UI_PROOF_DIRECTORY='+directory);
}finally{if(browser)await browser.close();if(trap.listening)await new Promise(r=>trap.close(r));if(process.env.STUDIO_KEEP_UI_PROOF!=='1'){assert.equal(path.dirname(directory),os.tmpdir());await rm(directory,{recursive:true,force:true});}}
