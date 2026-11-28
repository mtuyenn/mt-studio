import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium,expect} from '@playwright/test';

const run=promisify(execFile);
const root=path.resolve(import.meta.dirname,'../../../..');
const out=path.join(root,'target','acceptance');
const bin=process.env.FFMPEG_DIR||path.join(process.env.LOCALAPPDATA,'MocStudio/tools/ffmpeg-8.1-lgpl/ffmpeg-n8.1-latest-win64-lgpl-8.1/bin');
const digest=b=>createHash('sha256').update(b).digest('hex');
const api='http://127.0.0.1:4000/api';
async function ffmpeg(args){return (await run(path.join(bin,'ffmpeg.exe'),['-v','error',...args],{encoding:'buffer',windowsHide:true,maxBuffer:32*1024*1024})).stdout;}
async function rgb(file,frame){
 const selector=frame===undefined?[]:['-vf','select=eq(n\\,'+frame+')'];
 return ffmpeg(['-i',file,...selector,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
}
async function pcm(file,start,frames){
 return ffmpeg(['-i',file,'-ss',String(start/30),'-t',String(frames/30),'-vn','-ar','16000','-ac','1','-f','s16le','pipe:1']);
}
function correlation(output,source){
 const bytes=Math.min(output.length,source.length);
 let product=0,outputEnergy=0,sourceEnergy=0;
 for(let i=0;i+1<bytes;i+=2){
  const a=output.readInt16LE(i),b=source.readInt16LE(i);
  product+=a*b;outputEnergy+=a*a;sourceEnergy+=b*b;
 }
 return product/Math.sqrt(outputEnergy*sourceEnergy);
}
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1560,height:2080},deviceScaleFactor:1,permissions:['clipboard-read','clipboard-write']});
const results=[];
try{
 for(const format of ['post','video']){
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const id=(await readFile(path.join(root,'target','hf-'+format+'-id.txt'),'utf8')).trim();
  const route=api+'/drafts/'+id;
  const detail=()=>fetch(route).then(r=>r.json());
  const d=await detail();
  const v=d.versions.find(x=>x.number===2);assert.ok(v?.approved);assert.match(d.plan.engine,/agy/);
  const t=v.timeline,ext=format==='post'?'png':'mp4',label='Tải '+ext.toUpperCase();
  await page.goto('http://127.0.0.1:3000/drafts/'+id);
  const versions=page.getByLabel('Phiên bản',{exact:true}),caption=page.getByLabel('Caption',{exact:true});
  await versions.selectOption(String(v.id));await expect(caption).toHaveValue(v.caption);
  if(!d.versions.some(x=>x.number===3)){
   await caption.fill(v.caption+'\nCảm ơn bạn đã ghé xem.');
   await expect(page.getByRole('button',{name:label})).toBeDisabled();
   await page.getByRole('button',{name:'Lưu phiên bản'}).click();
   await expect(page.getByRole('button',{name:'Duyệt v3'})).toBeEnabled();
  }
  const history=await detail(),pending=history.versions.find(x=>x.number===3);
  assert.ok(pending&&!pending.approved);assert.equal((await fetch(route+'/versions/'+pending.id+'/export')).status,409);
  assert.equal(history.versions.find(x=>x.id===v.id).caption,v.caption);
  await versions.selectOption(String(pending.id));await expect(page.getByRole('button',{name:label})).toBeDisabled();
  await versions.selectOption(String(v.id));await expect(caption).toHaveValue(v.caption);
  await page.getByRole('button',{name:'Sao chép'}).click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),v.caption);
  const safe=page.getByLabel('Vùng an toàn',{exact:true});await safe.check();
  const file=path.join(out,'studio-'+id.slice(0,8)+'-v2.'+ext);
  const [download,response]=await Promise.all([
   page.waitForEvent('download',{timeout:240000}),
   page.waitForResponse(r=>r.url()===route+'/versions/'+v.id+'/export',{timeout:240000}),
   page.getByRole('button',{name:label}).click()
  ]);
  assert.ok(response.ok());assert.equal(download.suggestedFilename(),path.basename(file));await download.saveAs(file);
  const hash=digest(await readFile(file));const official=(format==='video'?'hf-bt709-version-':'hf-version-')+v.id+'.'+ext;
  assert.equal(hash,digest(await readFile(path.join(root,'storage/exports',official))));
  const {stdout}=await run(path.join(bin,'ffprobe.exe'),['-v','error','-count_frames','-show_streams','-of','json',file],{windowsHide:true});
  const streams=JSON.parse(stdout).streams,video=streams.find(s=>s.codec_type==='video'),audio=streams.find(s=>s.codec_type==='audio');
  assert.equal(video.width,1080);assert.equal(video.height,t.height);assert.equal(video.codec_name,format==='post'?'png':'h264');
  const count=Math.max(...Object.values(t.tracks).flatMap(track=>track.map(c=>c.start+c.duration)));
  assert.equal(+video.nb_read_frames,count);
  let rms=null;const voiceCorrelations=[];
  if(format==='video'){
   assert.equal(video.r_frame_rate,'30/1');assert.equal(audio.codec_name,'aac');assert.equal(+audio.sample_rate,48000);
   assert.ok(Math.abs(+audio.duration-count/30)<1/30);
   let energy=0,samples=0;
   for(const voice of t.tracks.voice){
    const source=path.join(root,'storage',voice.media.slice('/media/'.length));
    const [mixed,dry]=await Promise.all([pcm(file,voice.start,voice.duration),pcm(source,voice.offset,voice.duration)]);
    const match=correlation(mixed,dry);assert.ok(match>.9,'Lời đọc sai hoặc lệch thời gian ở frame '+voice.start+' · '+match);
    voiceCorrelations.push({startFrame:voice.start,correlation:match});
    for(let i=0;i<mixed.length;i+=2)energy+=(mixed.readInt16LE(i)/32768)**2;samples+=mixed.length/2;
   }
   rms=Math.sqrt(energy/samples);assert.ok(rms>.005,'Đoạn lời đọc bị im');
  }
  await safe.uncheck();
  const iframe=page.locator('iframe[title="Composition Studio"]');
  await page.addStyleTag({content:'.nle-stage{position:relative;z-index:9999}.picture{position:fixed!important;left:0!important;top:0!important;z-index:200!important;width:1080px!important;height:'+t.height+'px!important;max-width:none!important;box-shadow:none!important;border-radius:0!important;border:0!important;}'}); 
  const frame=page.frames().find(f=>f.parentFrame());await frame.waitForFunction(()=>window.studio&&document.querySelector('#stage img'));await frame.evaluate(()=>window.studio.ready());
  const samples=format==='post'?[0]:[...new Set(t.tracks.voice.map(c=>Math.min(count-1,c.start+Math.floor(c.duration/2))))];
  const mse=[];
  for(const n of samples){
   if(format==='video'){await page.getByLabel('Frame hiện tại').fill(String(n));await expect(page.getByLabel('Frame hiện tại')).toHaveValue(String(n));}
   const screenshot=path.join(out,format+'-preview-'+n+'.png');await iframe.screenshot({path:screenshot});
   const [actual,expected]=await Promise.all([rgb(file,format==='post'?undefined:n),rgb(screenshot)]);
   assert.equal(actual.length,expected.length);let sum=0,maxDelta=0;
   for(let i=0;i<actual.length;i++){const delta=Math.abs(actual[i]-expected[i]);sum+=delta*delta;maxDelta=Math.max(maxDelta,delta);}
   // Chrome dithers the gradient in embedded and top-level surfaces. Bound the worst pixel as well as the mean.
   const error=sum/actual.length;mse.push({frame:n,mse:error,maxChannelDelta:maxDelta});
   if(format==='post')assert.ok(maxDelta<=2&&error<.1,'PNG layout or colors differ from the full-size preview');
   else assert.ok(error<=40,'Preview mismatch at frame '+n+' MSE='+error);
  }
  assert.deepEqual(errors,[]);results.push({format,id,versionId:v.id,versionNumber:v.number,approvedAt:v.approved_at,unapprovedVersionId:pending.id,blockedStatus:409,sha256:hash,file,width:video.width,height:video.height,codec:video.codec_name,audio:audio?.codec_name,frames:count,fps:format==='video'?30:undefined,rms,voiceCorrelations,previewComparisons:mse});
  console.log('PASS',format,'v2',v.id,hash,mse);await page.close();
 }
 await writeFile(path.join(out,'verified.json'),JSON.stringify({checkedAt:new Date().toISOString(),results},null,2));
}finally{await browser.close();}
