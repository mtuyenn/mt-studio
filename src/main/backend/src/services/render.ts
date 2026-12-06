import {renderCachedVideo,renderResources,type RangeSnapshot} from './renderRanges';
import {cueReviewFrames} from './frameSampling';
import {frameSelection} from './frameSelection';
import {canonical,mediaIdentity,fileIdentity} from './artifacts';
import {bundle} from '@remotion/bundler';
import {cachedBundle} from './bundleCache';
import {renderStill,selectComposition,openBrowser} from '@remotion/renderer';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,copyFile,rename,rm,readFile,writeFile,utimes} from 'node:fs/promises';
import {useExportStorage} from './exportStorage';
import {renderNetworkOptions} from './renderNetwork';
import path from 'node:path';
import {origin,storage,Problem,rows} from '../config/db';
import {jobSignal} from './activity';
import {withRenderCancellation} from './renderCancellation';
import {videoRenderCoordinator} from './renderCoordinator';
import {duration,type TimelineState,type Version} from '../../../../shared/types';
import {chromium} from 'playwright-core';
import {chromePath,ffmpeg,run} from '../config/media';

let bundled:Promise<string>|undefined,player:Promise<string>|undefined,bundleKey='',playerKey='';
export async function rendererKey(){return createHash('sha256').update((await Promise.all(['src/services/preflight.ts','src/services/renderNetwork.ts','src/services/adminAccess.ts','src/remotion/isolation.ts','src/remotion/SceneKit.tsx','src/remotion/Mechanism3D.tsx','src/remotion/TraceDiagram.tsx','src/remotion/Composition.tsx','src/remotion/player.tsx','src/remotion/index.tsx','src/services/render.ts','src/services/bundleCache.ts','src/services/renderRanges.ts','src/services/renderCancellation.ts','package-lock.json','../../shared/types.ts','../../shared/narration.ts','../../shared/sceneSource.ts'].map(f=>readFile(f,'utf8')))).join('\n')).digest('hex');}
export async function compositionBundle(){const key=await rendererKey();if(key!==bundleKey){bundled=undefined;bundleKey=key;}return bundled??=cachedBundle(process.env.STUDIO_RENDER_CACHE_DIR||path.resolve('../../../target/remotion-cache'),key,outDir=>bundle({outDir,entryPoint:path.resolve('src/remotion/index.tsx'),webpackOverride:config=>({...config,resolve:{...config.resolve,alias:{...config.resolve?.alias,react:path.resolve('node_modules/react'),'react-dom':path.resolve('node_modules/react-dom')}}})})).catch(e=>{bundled=undefined;throw e;});}
export async function playerBundle(){const key=await rendererKey();if(key!==playerKey){player=undefined;playerKey=key;}return player??=(async()=>{const out=path.join(storage,'runtime');await mkdir(out,{recursive:true});const file=path.join(out,'player.js');await build({entryPoints:['src/remotion/player.tsx'],bundle:true,outfile:file,format:'iife',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});return file;})().catch(e=>{player=undefined;throw e;});}
async function metadata(t:TimelineState){await compositionBundle();const serveUrl=origin+'/studio/render/index.html';const inputProps={timeline:t,api:origin},chromiumOptions=await renderNetworkOptions();const composition=await selectComposition({serveUrl,id:'Studio',inputProps,chromiumOptions});return {serveUrl,inputProps,composition,chromiumOptions};}
const renders=new Map<string,Promise<string>>();
export class SceneRenderError extends Error {}
let readiness:Promise<string>|undefined,readinessKey='';
export async function rendererReady(){
 const key=await rendererKey();if(readinessKey!==key){readinessKey=key;readiness=undefined;}
 return readiness??=(async()=>{const t:TimelineState={format:'post',channel:'TikTok',template:'auto',width:1080,height:1350,fps:30,color:'#111522',tracks:{visual:[{id:'readiness',scene:'readiness',label:'readiness',start:0,duration:1,offset:0}],text:[],voice:[],music:[]}};
  const options=await metadata(t);const dir=path.join(storage,'runtime');await mkdir(dir,{recursive:true});await withRenderCancellation(cancelSignal=>renderStill({...options,cancelSignal,output:path.join(dir,'readiness.png'),frame:0,scale:1/10}));return key;
 })().catch(e=>{readiness=undefined;throw e;});
}
// A download serves the already saved artifact. Updating renderer code must not
// silently render a different video when somebody opens an old revision.
export async function savedExport(file:string|null|undefined,frames:number,finalized?:{hash:string}){
 if(!file)return;
 const resolved=path.resolve(file),root=path.resolve(storage,'exports')+path.sep;
 if(!resolved.toLowerCase().startsWith(root.toLowerCase()))throw new Problem(409,'Đường dẫn file xuất không hợp lệ');
 try{
  if(finalized){if(finalized.hash!==await fileIdentity(resolved))throw Error('Final video changed');return resolved;}
  const receipt=JSON.parse(await readFile(resolved+'.json','utf8'));
  if(receipt.quality!=='final'||receipt.frames!==frames||receipt.hash!==await fileIdentity(resolved))throw Error('File hoặc biên nhận không khớp');
  return resolved;
 }catch{throw new Problem(409,'File xuất đã thiếu hoặc thay đổi. Hãy kiểm tra lại bản dựng trước khi xuất.');}
}
type ReviewedRender={file:string;encodedHash:string;manifestHash:string};
export function draftWorkspace(id:string){
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw new Problem(400,'Invalid draft workspace');
 return path.join(storage,'roughcuts',id);
}
export async function exportVersion(v:Version,quality:'final'|'rough'='final',prior?:ReviewedRender,owner?:{id:string;review?:boolean}){
 return useExportStorage(async()=>{
  const file=await writeExport(v,quality,prior,owner);
  // A reused old file is new work too. Keep the grace period across the handoff
  // from the renderer to the database commit that records its owner.
  const used=new Date();await utimes(file,used,used);
  await utimes(file+'.json',used,used).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});
  return file;
 });
}
async function writeExport(v:Version,quality:'final'|'rough',prior?:ReviewedRender,owner?:{id:string;review?:boolean}){
 const work=owner?path.join(draftWorkspace(owner.id),'render'):path.join(storage,'exports');
 const destination=owner?.review?work:path.join(storage,'exports');
 let promote: string|undefined;
 const consumed={renderer:await rendererKey(),timeline:v.timeline,media:await mediaIdentity(v.timeline),resources:await renderResources(),quality};
 const inputKey=createHash('sha256').update(canonical(consumed)).digest('hex').slice(0,24);
 let snapshots:RangeSnapshot[]=[];
 if(prior){
  const bytes=await readFile(prior.file+'.json').catch(()=>null);
  if(bytes&&createHash('sha256').update(bytes).digest('hex')===prior.manifestHash){
   const saved=JSON.parse(bytes.toString('utf8'));
   if(saved.quality===quality&&saved.hash===prior.encodedHash){
    if(saved.inputKey===inputKey&&await fileIdentity(prior.file)===saved.hash){
     if(path.dirname(prior.file)===destination)return prior.file;
     promote=prior.file;
    }
    snapshots=(saved.ranges??[]).filter((r:any)=>r.snapshot).map(({key,hash}:RangeSnapshot)=>({key,hash}));
   }
  }
 }
 const hash=snapshots.length?createHash('sha256').update(canonical({inputKey,snapshots})).digest('hex').slice(0,24):inputKey;
 const renderId=path.join(destination,hash);let pending=renders.get(renderId);if(pending)return pending;
 pending=(async()=>{await mkdir(destination,{recursive:true});const out=path.join(destination,(quality==='rough'?'rough-':'remotion-')+hash+(v.timeline.format==='video'?'.mp4':'.png'));if(existsSync(out)){try{const saved=JSON.parse(await readFile(out+'.json','utf8'));if(saved.key===hash&&saved.hash===await fileIdentity(out))return out;}catch{}}
  const dir=await mkdtemp(path.join(destination,'work-'));const temp=path.join(dir,path.basename(out));
  try{
   if(promote&&prior){
    await copyFile(promote,temp);const receipt=await readFile(promote+'.json');
    if(await fileIdentity(temp)!==prior.encodedHash||createHash('sha256').update(receipt).digest('hex')!==prior.manifestHash)throw Error('Reviewed export changed before promotion');
    await rename(temp,out);await writeFile(out+'.json',JSON.stringify({...JSON.parse(receipt.toString()),key:hash}));return out;
   }
   const guardedOwner=v.timeline.format==='video'?owner:undefined;
   const ownerState=guardedOwner?(await rows<{run:string|null;dispatch:string|null}>("SELECT state->>'$.run' run,state->>'$.dispatchrun' dispatch FROM jobs WHERE draft_id=?",[guardedOwner.id]))[0]:undefined;
   const render=async()=>{
   if(guardedOwner){
    const [current]=await rows<{run:string|null;dispatch:string|null;deleting:number}>("SELECT state->>'$.run' run,state->>'$.dispatchrun' dispatch,JSON_CONTAINS_PATH(state,'one','$.deleteCleanup') deleting FROM jobs WHERE draft_id=?",[guardedOwner.id]);
    if(!current||current.deleting||!ownerState||current.run!==ownerState.run||current.dispatch!==ownerState.dispatch)throw new Problem(409,'Lượt xử lý đã thay đổi trong khi chờ render');
   }
   const options=await metadata(v.timeline);
   const reuse=v.timeline.format==='video'?await renderCachedVideo(v.timeline,options,quality,consumed.renderer,temp,snapshots,path.join(work,'ranges')):null;
   if(v.timeline.format!=='video')await withRenderCancellation(cancelSignal=>renderStill({...options,cancelSignal,output:temp,imageFormat:'png',frame:0}));
   const receipt={key:hash,inputKey,hash:await fileIdentity(temp),quality,frames:duration(v.timeline),...reuse};
   if(canonical(consumed)!==canonical({renderer:await rendererKey(),timeline:v.timeline,media:await mediaIdentity(v.timeline),resources:await renderResources(),quality}))throw Error('Render inputs changed while producing candidate');
   await rename(temp,out);await writeFile(out+'.json',JSON.stringify(receipt,null,2));return out;
   };
   return v.timeline.format==='video'?await videoRenderCoordinator.run({draftId:owner?.id,revision:v.id,quality,signal:jobSignal()},render):await render();
  }finally{await rm(dir,{recursive:true,force:true});}
 })().finally(()=>renders.delete(renderId));renders.set(renderId,pending);return pending;
}

export const contactSheetPageSize=16;
export async function contactSheet(t:TimelineState,encoded?:string,scenes?:ReadonlySet<string>,parent=path.join(storage,'exports')){
 const options=encoded?undefined:await metadata(t);await mkdir(parent,{recursive:true});const dir=await mkdtemp(path.join(parent,'visual-'));
 let browser:Awaited<ReturnType<typeof openBrowser>>|undefined;
 try{
  if(!encoded)browser=await openBrowser('chrome',{chromiumOptions:await renderNetworkOptions()});
  const tasks=t.tracks.visual.flatMap((c,i)=>{if(scenes&&!scenes.has(c.scene))return [];const local=t.format==='video'?[0,1,Math.floor(c.duration*.18),Math.floor(c.duration*.72),c.duration-2,c.duration-1,...cueReviewFrames(c,t.fps)]:[0];return [...new Set(local.map(f=>Math.max(0,Math.min(c.duration-1,f))))].sort((a,b)=>a-b).map(f=>({c,i,frame:Math.min(duration(t)-1,c.start+f)}));});
  const decoded=new Map<number,string>();
  if(encoded){const frames=[...new Set(tasks.map(t=>t.frame))].sort((a,b)=>a-b);const filter=path.join(dir,'select.ffilter');await writeFile(filter,'select='+frameSelection(frames));await run(ffmpeg,['-y','-loglevel','error','-i',encoded,'-filter_script:v',filter,'-fps_mode','vfr','-start_number','0',path.join(dir,'encoded-%05d.png')],{windowsHide:true,timeout:120000,signal:jobSignal()});frames.forEach((frame,i)=>decoded.set(frame,path.join(dir,'encoded-'+String(i).padStart(5,'0')+'.png')));}
  const shots:{file:string;label:string}[]=new Array(tasks.length);let next=0,failure:unknown;
  const worker=async()=>{while(next<tasks.length&&!failure){const index=next++,{c,i,frame}=tasks[index],file=decoded.get(frame)||path.join(dir,index+'.png');try{if(!encoded)await withRenderCancellation(cancelSignal=>renderStill({...options!,cancelSignal,output:file,frame,scale:1/3,puppeteerInstance:browser}));shots[index]={file,label:`Cảnh ${i+1} · ${(frame/30).toFixed(2)}s`};}catch(e){failure=new SceneRenderError(`Cảnh ${i+1} (${c.scene}), frame ${frame}: ${(e as Error).message}`);}}};
  await Promise.allSettled([worker(),worker()]);jobSignal()?.throwIfAborted();if(failure)throw failure;
  const layout=await chromium.launch({executablePath:chromePath(),headless:true});
  try{const page=await layout.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
   await page.route('http://visual.local/**',async route=>{const index=Number(new URL(route.request().url()).pathname.slice(1));await route.fulfill({path:shots[index].file,contentType:'image/png'});});
   await page.setContent('<html><body style="margin:0;background:#151821;color:white;font:18px sans-serif"><main style="display:grid;grid-template-columns:repeat(4,360px)">'+shots.map((s,i)=>`<section><div style="padding:8px">${s.label}</div><img width="360" src="http://visual.local/${i}"></section>`).join('')+'</main></body></html>');
   await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));const sheet=path.join(dir,'sheet.png');await page.screenshot({path:sheet,fullPage:true});
   // Pack 16 phone-scale (360px) frames per JPEG page (4 columns = 1440px) so the
   // reviewer reads fewer, much lighter pages at identical 1:1 360px pixel resolution.
   const sheets:string[]=[];
   for(let start=0;start<shots.length;start+=contactSheetPageSize){
    await page.setContent('<html><body style="margin:0;background:#151821;color:white;font:18px sans-serif"><main style="display:grid;grid-template-columns:repeat(4,360px)">'+shots.slice(start,start+contactSheetPageSize).map((s,i)=>`<section><div style="padding:8px">${s.label}</div><img width="360" src="http://visual.local/${start+i}"></section>`).join('')+'</main></body></html>');
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));const file=path.join(dir,'sheet-'+sheets.length+'.png');await page.screenshot({path:file,fullPage:true});sheets.push(file);
   }
   return {sheet,sheets,dir,shots:shots.map((shot,i)=>({...shot,frame:tasks[i].frame,scene:tasks[i].c.scene}))};
  }finally{await layout.close();}
 }catch(e){await rm(dir,{recursive:true,force:true});throw e;}finally{await browser?.close({silent:true});}
}
