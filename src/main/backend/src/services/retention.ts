import {rm,readdir,lstat,readFile} from 'node:fs/promises';
import {cleanExportStorage} from './exportStorage';
import path from 'node:path';
import {rows,db,storage,Problem,transaction} from '../config/db';
import {fileIdentity} from './artifacts';
import {detail} from '../models/studio';
import {uploadingFiles} from './uploadFiles';
import {type Version,type TimelineState} from '../../../../shared/types';
export function assetsIn(t?:TimelineState|null){return t?Object.values(t.tracks).flat().flatMap(c=>[c.media,c.backdrop?.media]).filter((x):x is string=>!!x):[];}
function assetPath(value:string){
 const file=value.startsWith('/media/')?path.resolve(storage,value.slice(7)):path.isAbsolute(value)?path.resolve(value):null;
 const normalize=(p:string)=>process.platform==='win32'?p.toLowerCase():p;
 if(!file||!normalize(file).startsWith(normalize(path.resolve(storage)+path.sep)))return null;return normalize(file);
}
export async function referencedAssets(options:{ignoreJob?:string;excludeDraft?:string}={},cx:typeof db=db){
 const active=await rows<{output:Version|null;export_path:string|null;publishing:unknown}>('SELECT output,export_path,publishing,channel_profile,skill_snapshot FROM drafts WHERE id<>?',[options.excludeDraft||''],cx);
 const sources=await rows<unknown>('SELECT s.* FROM sources s JOIN drafts d ON d.id=s.draft_id WHERE d.id<>?',[options.excludeDraft||''],cx);
 const jobs=await rows<{state:unknown}>('SELECT state,plan FROM jobs WHERE draft_id<>?',[options.excludeDraft||options.ignoreJob||''],cx);const skills=await rows<{settings:unknown}>('SELECT settings FROM skill',[],cx);
 const telegram=await rows<{brief:unknown}>('SELECT brief FROM telegram_orders',[],cx);
 const deliveries=await rows<{file:string}>('SELECT file FROM telegram_deliveries',[],cx);
 const customerAssets=await rows<{media:string}>('SELECT media FROM customer_assets',[],cx);
 const revisions=await rows('SELECT snapshot FROM draft_revisions WHERE draft_id<>?',[options.excludeDraft||''],cx);
 const attempts=await rows("SELECT file,media FROM publication_attempts WHERE draft_id<>? AND status IN ('preparing','sending','uncertain','scheduled','published')",[options.excludeDraft||''],cx);
 const referenced=new Set<string>();
 const visit=(value:unknown)=>{if(typeof value==='string'){const file=assetPath(value);if(file)referenced.add(file);}else if(value&&typeof value==='object')for(const item of Object.values(value))visit(item);};visit([active,sources,jobs,skills,telegram,deliveries,customerAssets,revisions,attempts]);for(const d of active)if(d.export_path&&!d.output?.finalized)referenced.add(assetPath(d.export_path+'.json')!);return referenced;
}
export async function removeUnused(candidates:string[],options:{ignoreJob?:string;excludeDraft?:string}={}){
 const referenced=await referencedAssets(options);let removed=0;
 for(const value of new Set(candidates)){
  const resolved=assetPath(value);if(!resolved||referenced.has(resolved))continue;
  const relative=value.startsWith('/media/')?value.slice(7):path.relative(storage,value);
  if(!/^(?:(uploads|voice|exports)[\\/][\w.-]+|references[\\/](?:analysis|backdrops)[\\/](?:[a-f0-9]{64}[\\/])?[\w.-]+\.(?:png|jpe?g))$/.test(relative))continue;
  const file=path.resolve(storage,relative);if(!file.startsWith(path.resolve(storage)+path.sep))throw Error('Đường dẫn dọn file ngoài storage');
  await rm(file,{force:true});if(/^(voice|exports)[\\/]/.test(relative)&&!referenced.has(assetPath(file+'.json')!))await rm(file+'.json',{force:true});removed++;
 }return removed;
}
export async function recordPublished(id:string,receipt:{platform:string;postId:string;url:string;publishedAt:string;status:'published';revision:number}){
 const result=await transaction(async cx=>{
  await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[id]);const d=await detail(id);
  if(d.published&&(d.published as {revision:number}).revision===receipt.revision)return {alreadyPublished:true,files:[] as string[]};
  const pending=d.publishing?.filter(p=>p.revision===receipt.revision)||[];const remaining=d.publishing?.filter(p=>p.revision!==receipt.revision)||[];
  await cx.query("UPDATE publication_attempts SET status='published',response=?,error=NULL WHERE draft_id=? AND revision=?",[JSON.stringify(receipt),id,receipt.revision]);
  const editInProgress=!!d.state.request&&d.status!=='done';
  if(receipt.revision!==d.output?.id||editInProgress){
   if(!pending.length)throw new Problem(409,'Biên nhận không khớp bản dựng nào đã gửi đăng');
   await cx.query('UPDATE drafts SET publishing=? WHERE id=?',[JSON.stringify(remaining),id]);return {superseded:true,files:pending.flatMap(p=>[p.media,p.file])};
  }
  if(d.format==='video'||d.output.finalized){
   await cx.query('UPDATE drafts SET published=?,publishing=? WHERE id=?',[JSON.stringify(receipt),JSON.stringify(remaining),id]);
   return {files:pending.flatMap(p=>[p.media,p.file])};
  }
  const files=[...assetsIn(d.output.timeline),...d.sources.map(s=>s.media).filter((x):x is string=>!!x),...(d.export_path?[d.export_path]:[]),...pending.flatMap(p=>[p.media,p.file])];
  await cx.query('UPDATE drafts SET published=?,output=NULL,export_path=NULL,publishing=? WHERE id=?',[JSON.stringify(receipt),JSON.stringify(remaining),id]);
  await cx.query('UPDATE sources SET media=NULL WHERE draft_id=?',[id]);
  await cx.query("UPDATE jobs SET plan=NULL,state=JSON_OBJECT(),events=JSON_ARRAY(),stage='Đã đăng thành công',status='done',progress=100 WHERE draft_id=?",[id]);return {files};
 });
 const {files,...status}=result;return {ok:true,...status,removed:await removeUnused(files)};
}

const orphanGraceMs=60*60*1000;
// Restrict collection to renderer-owned artifacts. Telegram snapshots and
// arbitrary user files are not garbage-collected by filename.
const exportArtifact=/^(?:remotion|rough)-[a-f\d]{24}\.(?:mp4|png)(?:\.json)?$/i;
const rangeArtifact=/^(?:(?:snapshot-)?[a-f\d]{64}(?:-[a-f\d]{64})?\.mp4|audio-[a-f\d]{64}\.wav)(?:\.json)?$/i;
export async function cleanOrphanExports(){
 return cleanExportStorage(async()=>{
  if((await rows("SELECT draft_id FROM jobs WHERE status IN ('running','queued') LIMIT 1")).length)return {removed:0,skipped:true};
  const root=path.resolve(storage,'exports'),normalized=assetPath(root)!;
  const rootInfo=await lstat(root).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});
  if(rootInfo&&(rootInfo.isSymbolicLink()||!rootInfo.isDirectory()))return {removed:0,skipped:true};
  const cutoff=Date.now()-orphanGraceMs,candidates:string[]=[];
  async function inspect(dir:string,pattern:RegExp){
   for(const entry of await readdir(dir,{withFileTypes:true}))if(entry.isFile()&&pattern.test(entry.name))candidates.push(path.join(dir,entry.name));
  }
  if(rootInfo)await inspect(root,exportArtifact);
  const ranges=path.join(root,'ranges'),rangeInfo=await lstat(ranges).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});
  if(rangeInfo?.isDirectory()&&!rangeInfo.isSymbolicLink())await inspect(ranges,rangeArtifact);
  const references=await referencedAssets();
  for(const file of candidates){
   const info=await lstat(file);if(info.mtimeMs>=cutoff)references.add(assetPath(file)!);
  }
  const pending=[...references],seen=new Set<string>();
  // Receipts can own cached ranges not named directly in a database row.
  while(pending.length){
   const file=pending.pop()!;if(seen.has(file))continue;seen.add(file);
   const info=await lstat(file).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});
   if(!info||info.isSymbolicLink()||!info.isFile())continue;
   if(/\.(mp4|png|wav)$/i.test(file)){
    const sidecar=file+'.json';references.add(sidecar);pending.push(sidecar);
   }
   if(!file.endsWith('.json'))continue;
   // Fail closed on a corrupt live receipt instead of guessing its dependencies.
   const value=JSON.parse(await readFile(file,'utf8'));
   const visit=(item:unknown)=>{
    if(typeof item==='string'){const target=assetPath(item);if(target&&!references.has(target)){references.add(target);pending.push(target);}}
    else if(item&&typeof item==='object')for(const child of Object.values(item))visit(child);
   };visit(value);
  }
  const protectedPath=(file:string)=>[...references].some(ref=>file===ref||file.startsWith(ref+path.sep));
  let removed=0;
  const uploads=path.join(storage,'uploads');
  for(const entry of await readdir(uploads,{withFileTypes:true}).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return [];})){
   if(!entry.isFile()||!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\.(png|jpg|webp|pdf)$/i.test(entry.name))continue;
   const file=path.join(uploads,entry.name);if(uploadingFiles.has(file)||protectedPath(assetPath(file)!))continue;
   const info=await lstat(file);if(info.isFile()&&!info.isSymbolicLink()&&info.mtimeMs<Date.now()-24*60*60*1000){await rm(file);removed++;}
  }
  for(const file of candidates){
   const key=assetPath(file)!;if(!key.startsWith(normalized+path.sep)||protectedPath(key))continue;
   const base=key.endsWith('.json')?key.slice(0,-5):key;
   if(protectedPath(base)||protectedPath(base+'.json'))continue;
   const info=await lstat(file).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});
   if(!info?.isFile()||info.isSymbolicLink()||info.mtimeMs>=cutoff)continue;
   await rm(file);removed++;
  }
  // Interrupted encoder/contact-sheet directories have no durable owner.
  // Inspect every descendant before removing a directory; never follow links.
  async function disposable(dir:string):Promise<boolean>{
   const key=assetPath(dir)!;
   if(protectedPath(key)||[...references].some(ref=>ref.startsWith(key+path.sep)))return false;
   const info=await lstat(dir);if(info.isSymbolicLink()||info.mtimeMs>=cutoff)return false;
   if(info.isDirectory())for(const entry of await readdir(dir))if(!await disposable(path.join(dir,entry)))return false;
   return info.isDirectory()||info.isFile();
  }
  for(const parent of [...(rootInfo?[root]:[]),...(rangeInfo?.isDirectory()&&!rangeInfo.isSymbolicLink()?[ranges]:[])]){
   for(const entry of await readdir(parent,{withFileTypes:true})){
    if(!entry.isDirectory()||!(/^(?:work|visual|mux|audio-work)-[a-z\d]{6}$/i.test(entry.name)))continue;
    const directory=path.join(parent,entry.name);
    if(await disposable(directory)){await rm(directory,{recursive:true,force:true});removed++;}
   }
  }
  const workspaces=path.join(storage,'roughcuts');
  const workspaceInfo=await lstat(workspaces).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});
  if(workspaceInfo?.isDirectory()&&!workspaceInfo.isSymbolicLink()){
   const owners=new Set((await rows<{id:string}>('SELECT id FROM drafts')).map(d=>d.id.toLowerCase()));
   for(const entry of await readdir(workspaces,{withFileTypes:true})){
    if(!entry.isDirectory()||!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(entry.name)||owners.has(entry.name.toLowerCase()))continue;
    const directory=path.join(workspaces,entry.name);
    if(await disposable(directory)){await rm(directory,{recursive:true,force:true});removed++;}
   }
  }
  return {removed,skipped:false};
 });
}
