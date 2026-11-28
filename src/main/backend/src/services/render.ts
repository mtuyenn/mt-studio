import {renderCachedVideo,renderResources} from './renderRanges';
import {cueReviewFrames} from './frameSampling';
import {frameSelection} from './frameSelection';
import {canonical,mediaIdentity,fileIdentity} from './artifacts';
import {bundle} from '@remotion/bundler';
import {renderStill,selectComposition,openBrowser} from '@remotion/renderer';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,rename,rm,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {origin,storage,Problem} from '../config/db';
import {duration,type TimelineState,type Version} from '../../../../shared/types';
import {chromium} from 'playwright-core';
import {chromePath,ffmpeg,run} from '../config/media';

let bundled:Promise<string>|undefined,player:Promise<string>|undefined,bundleKey='',playerKey='';
export async function rendererKey(){return createHash('sha256').update((await Promise.all(['src/services/preflight.ts','src/remotion/SceneKit.tsx','src/remotion/Composition.tsx','src/remotion/player.tsx','src/remotion/index.tsx','src/services/render.ts','src/services/renderRanges.ts','package-lock.json','../../shared/types.ts','../../shared/narration.ts'].map(f=>readFile(f,'utf8')))).join('\n')).digest('hex');}
export async function compositionBundle(){const key=await rendererKey();if(key!==bundleKey){bundled=undefined;bundleKey=key;}return bundled??=bundle({entryPoint:path.resolve('src/remotion/index.tsx'),webpackOverride:config=>({...config,resolve:{...config.resolve,alias:{...config.resolve?.alias,react:path.resolve('node_modules/react'),'react-dom':path.resolve('node_modules/react-dom')}}})}).catch(e=>{bundled=undefined;throw e;});}
export async function playerBundle(){const key=await rendererKey();if(key!==playerKey){player=undefined;playerKey=key;}return player??=(async()=>{const out=path.join(storage,'runtime');await mkdir(out,{recursive:true});const file=path.join(out,'player.js');await build({entryPoints:['src/remotion/player.tsx'],bundle:true,outfile:file,format:'iife',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});return file;})().catch(e=>{player=undefined;throw e;});}
async function metadata(t:TimelineState){const serveUrl=await compositionBundle();const inputProps={timeline:t,api:origin};const composition=await selectComposition({serveUrl,id:'Studio',inputProps});return {serveUrl,inputProps,composition};}
const renders=new Map<string,Promise<string>>();
export class SceneRenderError extends Error {}
let readiness:Promise<string>|undefined,readinessKey='';
export async function rendererReady(){
 const key=await rendererKey();if(readinessKey!==key){readinessKey=key;readiness=undefined;}
 return readiness??=(async()=>{const t:TimelineState={format:'post',channel:'TikTok',template:'auto',width:1080,height:1350,fps:30,color:'#111522',tracks:{visual:[{id:'readiness',scene:'readiness',label:'readiness',start:0,duration:1,offset:0}],text:[],voice:[],music:[]}};
  const options=await metadata(t);const dir=path.join(storage,'runtime');await mkdir(dir,{recursive:true});await renderStill({...options,output:path.join(dir,'readiness.png'),frame:0,scale:1/10});return key;
 })().catch(e=>{readiness=undefined;throw e;});
}
// A download serves the already saved artifact. Updating renderer code must not
// silently render a different video when somebody opens an old revision.
export async function savedExport(file:string|null|undefined,frames:number){
 if(!file)return;
 const resolved=path.resolve(file),root=path.resolve(storage,'exports')+path.sep;
 if(!resolved.toLowerCase().startsWith(root.toLowerCase()))throw new Problem(409,'Đường dẫn file xuất không hợp lệ');
 try{
  const receipt=JSON.parse(await readFile(resolved+'.json','utf8'));
  if(receipt.quality!=='final'||receipt.frames!==frames||receipt.hash!==await fileIdentity(resolved))throw Error('File hoặc biên nhận không khớp');
  return resolved;
 }catch{throw new Problem(409,'File xuất đã thiếu hoặc thay đổi. Hãy kiểm tra lại bản dựng trước khi xuất.');}
}
export async function exportVersion(v:Version,quality:'final'|'rough'='final'){
 const consumed={renderer:await rendererKey(),timeline:v.timeline,media:await mediaIdentity(v.timeline),resources:await renderResources(),quality};
 const hash=createHash('sha256').update(canonical(consumed)).digest('hex').slice(0,24);
 let pending=renders.get(hash);if(pending)return pending;
 pending=(async()=>{await mkdir(path.join(storage,'exports'),{recursive:true});const out=path.join(storage,'exports',(quality==='rough'?'rough-':'remotion-')+hash+(v.timeline.format==='video'?'.mp4':'.png'));if(existsSync(out)){try{const saved=JSON.parse(await readFile(out+'.json','utf8'));if(saved.key===hash&&saved.hash===await fileIdentity(out))return out;}catch{}}
  const options=await metadata(v.timeline);const dir=await mkdtemp(path.join(storage,'exports','work-'));const temp=path.join(dir,path.basename(out));
  try{const reuse=v.timeline.format==='video'?await renderCachedVideo(v.timeline,options,quality,await rendererKey(),temp):null;
   if(v.timeline.format!=='video')await renderStill({...options,output:temp,imageFormat:'png',frame:0});
   const receipt={key:hash,hash:await fileIdentity(temp),quality,frames:duration(v.timeline),...reuse};
   if(canonical(consumed)!==canonical({renderer:await rendererKey(),timeline:v.timeline,media:await mediaIdentity(v.timeline),resources:await renderResources(),quality}))throw Error('Render inputs changed while producing candidate');
   await rename(temp,out);await writeFile(out+'.json',JSON.stringify(receipt,null,2));return out;
  }finally{await rm(dir,{recursive:true,force:true});}
 })().finally(()=>renders.delete(hash));renders.set(hash,pending);return pending;
}

export async function contactSheet(t:TimelineState,encoded?:string){
 const options=encoded?undefined:await metadata(t);const dir=await mkdtemp(path.join(storage,'exports','visual-'));
 let browser:Awaited<ReturnType<typeof openBrowser>>|undefined;
 try{
  if(!encoded)browser=await openBrowser('chrome');
  const tasks=t.tracks.visual.flatMap((c,i)=>{const local=t.format==='video'?[0,1,Math.floor(c.duration*.18),Math.floor(c.duration*.72),c.duration-2,c.duration-1,...cueReviewFrames(c,t.fps)]:[0];return [...new Set(local.map(f=>Math.max(0,Math.min(c.duration-1,f))))].sort((a,b)=>a-b).map(f=>({c,i,frame:Math.min(duration(t)-1,c.start+f)}));});
  const decoded=new Map<number,string>();
  if(encoded){const frames=[...new Set(tasks.map(t=>t.frame))].sort((a,b)=>a-b);const filter=path.join(dir,'select.ffilter');await writeFile(filter,'select='+frameSelection(frames));await run(ffmpeg,['-y','-loglevel','error','-i',encoded,'-filter_script:v',filter,'-fps_mode','vfr','-start_number','0',path.join(dir,'encoded-%05d.png')],{windowsHide:true,timeout:120000});frames.forEach((frame,i)=>decoded.set(frame,path.join(dir,'encoded-'+String(i).padStart(5,'0')+'.png')));}
  const shots:{file:string;label:string}[]=new Array(tasks.length);let next=0,failure:unknown;
  const worker=async()=>{while(next<tasks.length&&!failure){const index=next++,{c,i,frame}=tasks[index],file=decoded.get(frame)||path.join(dir,index+'.png');try{if(!encoded)await renderStill({...options!,output:file,frame,scale:1/3,puppeteerInstance:browser});shots[index]={file,label:`Cảnh ${i+1} · ${(frame/30).toFixed(2)}s`};}catch(e){failure=new SceneRenderError(`Cảnh ${i+1} (${c.scene}), frame ${frame}: ${(e as Error).message}`);}}};
  await Promise.allSettled([worker(),worker()]);if(failure)throw failure;
  const layout=await chromium.launch({executablePath:chromePath(),headless:true});
  try{const page=await layout.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
   await page.route('http://visual.local/**',async route=>{const index=Number(new URL(route.request().url()).pathname.slice(1));await route.fulfill({path:shots[index].file,contentType:'image/png'});});
   await page.setContent('<html><body style="margin:0;background:#151821;color:white;font:18px sans-serif"><main style="display:grid;grid-template-columns:repeat(4,360px)">'+shots.map((s,i)=>`<section><div style="padding:8px">${s.label}</div><img width="360" src="http://visual.local/${i}"></section>`).join('')+'</main></body></html>');
   await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));const sheet=path.join(dir,'sheet.png');await page.screenshot({path:sheet,fullPage:true});
   // Small pages keep labels readable to the reviewer instead of shrinking a
   // many-thousand-pixel strip. The full sheet remains the operator overview.
   const sheets:string[]=[];
   for(let start=0;start<shots.length;start+=12){
    await page.setContent('<html><body style="margin:0;background:#151821;color:white;font:18px sans-serif"><main style="display:grid;grid-template-columns:repeat(3,360px)">'+shots.slice(start,start+12).map((s,i)=>`<section><div style="padding:8px">${s.label}</div><img width="360" src="http://visual.local/${start+i}"></section>`).join('')+'</main></body></html>');
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));const file=path.join(dir,'sheet-'+sheets.length+'.png');await page.screenshot({path:file,fullPage:true});sheets.push(file);
   }
   return {sheet,sheets,dir,shots:shots.map((shot,i)=>({...shot,frame:tasks[i].frame,scene:tasks[i].c.scene}))};
  }finally{await layout.close();}
 }catch(e){await rm(dir,{recursive:true,force:true});throw e;}finally{await browser?.close({silent:true});}
}
