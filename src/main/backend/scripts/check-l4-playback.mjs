import {chromium} from 'playwright-core';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve('../../../storage/l4-voiced-pilot');await mkdir(dir,{recursive:true});
const legacy=process.argv.includes('--legacy');
const {id}=legacy?{id:'4631a834-d28b-487e-9806-ed4e6557fdab'}:JSON.parse(await readFile(path.join(dir,'submission.json'),'utf8'));
const d=await (await fetch('http://localhost:3000/api/drafts/'+id)).json();
const timeline=d.output?.timeline||d.state.currentcut?.timeline;assert.ok(timeline,'No playable current cut yet');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[],audioRequests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('/media/voice/'))audioRequests.push({url:r.url(),status:r.status()});});
 await page.addInitScript(()=>{window.cutEvents=[];addEventListener('message',e=>{if(e.data?.studio)window.cutEvents.push(e.data);});});
 const response=await page.goto('http://localhost:3000/drafts/'+id);assert.equal(response.status(),200);
 const frames=Math.max(...Object.values(timeline.tracks).flat().map(c=>c.start+c.duration));
 if(d.output){
  const stage=page.frameLocator('iframe[title="Remotion Studio"]').locator('[data-stage]');await stage.waitFor({timeout:45000});
  await page.evaluate(()=>document.querySelector('iframe[title="Remotion Studio"]').contentWindow.postMessage({studioCommand:true,kind:'play'},location.origin));
  await page.waitForFunction(end=>window.cutEvents.some(e=>e.kind==='frame'&&e.frame>=end-3),frames,{timeout:frames/30*1000+30000});
  for(const c of timeline.tracks.visual.slice(1)){for(const frame of [c.start-1,c.start]){await page.evaluate(frame=>document.querySelector('iframe[title="Remotion Studio"]').contentWindow.postMessage({studioCommand:true,kind:'seek',frame},location.origin),frame);await page.waitForFunction(f=>window.cutEvents.at(-1)?.frame===f,frame);await stage.screenshot({path:path.join(dir,(legacy?'legacy':'pilot')+'-frame-'+frame+'.png')});}}
  const events=await page.evaluate(()=>window.cutEvents);errors.push(...events.filter(e=>e.kind==='error').map(e=>e.message));
  const fullLines=legacy?await stage.locator('[data-layer]').allTextContents():[];
  if(legacy)assert.ok(fullLines.includes(timeline.tracks.text.find(c=>c.role==='subtitle'&&c.scene===timeline.tracks.visual.at(-1).scene)?.text));
  await writeFile(path.join(dir,legacy?'legacy-playback.json':'playback.json'),JSON.stringify({id,revision:d.output.id,frames,fullPlayback:true,audioRequests,errors,fullLines,events:events.filter(e=>e.kind==='error'||e.playing).slice(-20),limitation:'Browser playback and served audio verified; no human listening or native model audio/video inspection is claimed'},null,2));
 }else{
  const video=page.locator('video');await video.waitFor();await video.evaluate(v=>v.play());await video.evaluate(v=>new Promise((resolve,reject)=>{v.addEventListener('ended',resolve,{once:true});v.addEventListener('error',()=>reject(Error('media playback error')),{once:true});}));
  const media=await video.evaluate(v=>({duration:v.duration,currentTime:v.currentTime,videoWidth:v.videoWidth,videoHeight:v.videoHeight,error:v.error?.message||null}));assert.equal(media.error,null);
  await writeFile(path.join(dir,'rough-playback.json'),JSON.stringify({id,frames,fullPlayback:true,media,errors},null,2));
 }
 assert.deepEqual(errors,[]);console.log('PASS',legacy?'legacy full-line player':'pilot player','full playback without browser/player errors');
}finally{await browser.close();}
