import {bundle} from '@remotion/bundler';
import {renderMedia,renderStill,selectComposition,openBrowser} from '@remotion/renderer';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,rename,rm,readFile} from 'node:fs/promises';
import path from 'node:path';
import {origin,storage} from '../config/db';
import {type TimelineState,type Version} from '../../../../shared/types';
import {chromium} from 'playwright-core';
import {chromePath} from '../config/media';

let bundled:Promise<string>|undefined,player:Promise<string>|undefined,bundleKey='',playerKey='';
async function rendererKey(){return createHash('sha256').update((await Promise.all(['src/remotion/Composition.tsx','src/remotion/player.tsx','src/remotion/index.tsx','src/services/render.ts','package-lock.json'].map(f=>readFile(f,'utf8')))).join('\n')).digest('hex');}
export async function compositionBundle(){const key=await rendererKey();if(key!==bundleKey){bundled=undefined;bundleKey=key;}return bundled??=bundle({entryPoint:path.resolve('src/remotion/index.tsx'),webpackOverride:config=>({...config,resolve:{...config.resolve,alias:{...config.resolve?.alias,react:path.resolve('node_modules/react'),'react-dom':path.resolve('node_modules/react-dom')}}})}).catch(e=>{bundled=undefined;throw e;});}
export async function playerBundle(){const key=await rendererKey();if(key!==playerKey){player=undefined;playerKey=key;}return player??=(async()=>{const out=path.join(storage,'runtime');await mkdir(out,{recursive:true});const file=path.join(out,'player.js');await build({entryPoints:['src/remotion/player.tsx'],bundle:true,outfile:file,format:'iife',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});return file;})().catch(e=>{player=undefined;throw e;});}
async function metadata(t:TimelineState){const serveUrl=await compositionBundle();const inputProps={timeline:t,api:origin};const composition=await selectComposition({serveUrl,id:'Studio',inputProps});return {serveUrl,inputProps,composition};}
const renders=new Map<string,Promise<string>>();
export class SceneRenderError extends Error {}
function canonical(value:unknown):string{return JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);}
export async function exportVersion(v:Version){
 const hash=createHash('sha256').update(await rendererKey()).update(canonical(v.timeline)).digest('hex').slice(0,24);
 let pending=renders.get(hash);if(pending)return pending;
 pending=(async()=>{await mkdir(path.join(storage,'exports'),{recursive:true});const out=path.join(storage,'exports','remotion-'+hash+(v.timeline.format==='video'?'.mp4':'.png'));if(existsSync(out))return out;
  const options=await metadata(v.timeline);const dir=await mkdtemp(path.join(storage,'exports','work-'));const temp=path.join(dir,path.basename(out));
  try{if(v.timeline.format==='video')await renderMedia({...options,codec:'h264',audioCodec:'aac',audioBitrate:'192k',crf:18,pixelFormat:'yuv420p',outputLocation:temp,concurrency:2,timeoutInMilliseconds:90000,...(process.env.REMOTION_LICENSE_KEY?{licenseKey:process.env.REMOTION_LICENSE_KEY}:{})});
   else await renderStill({...options,output:temp,imageFormat:'png',frame:0});
   await rename(temp,out);return out;
  }finally{await rm(dir,{recursive:true,force:true});}
 })().finally(()=>renders.delete(hash));renders.set(hash,pending);return pending;
}

export async function contactSheet(t:TimelineState){
 const options=await metadata(t);const dir=await mkdtemp(path.join(storage,'exports','visual-'));
 let browser:Awaited<ReturnType<typeof openBrowser>>|undefined;
 try{
  browser=await openBrowser('chrome');
  const tasks=t.tracks.visual.flatMap((c,i)=>(t.format==='video'?[.18,.72]:[0]).map(fraction=>({c,i,frame:Math.min(options.composition.durationInFrames-1,c.start+Math.floor((c.duration-1)*fraction))})));
  const shots:{file:string;label:string}[]=new Array(tasks.length);let next=0,failure:unknown;
  const worker=async()=>{while(next<tasks.length&&!failure){const index=next++,{c,i,frame}=tasks[index],file=path.join(dir,index+'.png');try{await renderStill({...options,output:file,frame,scale:1/3,puppeteerInstance:browser});shots[index]={file,label:`Cảnh ${i+1} · ${(frame/30).toFixed(2)}s`};}catch(e){failure=new SceneRenderError(`Cảnh ${i+1} (${c.scene}), frame ${frame}: ${(e as Error).message}`);}}};
  await Promise.allSettled([worker(),worker()]);if(failure)throw failure;
  const layout=await chromium.launch({executablePath:chromePath(),headless:true});
  try{const page=await layout.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
   await page.route('http://visual.local/**',async route=>{const index=Number(new URL(route.request().url()).pathname.slice(1));await route.fulfill({path:shots[index].file,contentType:'image/png'});});
   await page.setContent('<html><body style="margin:0;background:#151821;color:white;font:18px sans-serif"><main style="display:grid;grid-template-columns:repeat(4,360px)">'+shots.map((s,i)=>`<section><div style="padding:8px">${s.label}</div><img width="360" src="http://visual.local/${i}"></section>`).join('')+'</main></body></html>');
   await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));const sheet=path.join(dir,'sheet.png');await page.screenshot({path:sheet,fullPage:true});return {sheet,dir};
  }finally{await layout.close();}
 }catch(e){await rm(dir,{recursive:true,force:true});throw e;}finally{await browser?.close({silent:true});}
}
