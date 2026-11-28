import {rm} from 'node:fs/promises';
import path from 'node:path';
import {rows,db,storage,Problem,transaction} from '../config/db';
import {detail} from '../models/studio';
import type {TimelineState} from '../../../../shared/types';
export function assetsIn(t?:TimelineState|null){return t?Object.values(t.tracks).flat().flatMap(c=>[c.media,c.backdrop?.media]).filter((x):x is string=>!!x):[];}
function assetPath(value:string){
 const file=value.startsWith('/media/')?path.resolve(storage,value.slice(7)):path.isAbsolute(value)?path.resolve(value):null;
 if(!file||!file.startsWith(path.resolve(storage)+path.sep))return null;return process.platform==='win32'?file.toLowerCase():file;
}
export async function removeUnused(candidates:string[]){
 const active=await rows<{output:unknown;export_path:string|null;publishing:unknown}>('SELECT output,export_path,publishing FROM drafts');
 const sources=await rows<{media:string|null}>('SELECT media FROM sources s JOIN drafts d ON d.id=s.draft_id WHERE d.published IS NULL');
 const jobs=await rows<{state:unknown}>("SELECT state FROM jobs WHERE status IN ('queued','running','failed')");const skills=await rows<{settings:unknown}>('SELECT settings FROM skill');
 const referenced=new Set<string>();
 const visit=(value:unknown)=>{if(typeof value==='string'){const file=assetPath(value);if(file)referenced.add(file);}else if(value&&typeof value==='object')for(const item of Object.values(value))visit(item);};visit([active,sources,jobs,skills]);let removed=0;
 for(const value of new Set(candidates)){
  const resolved=assetPath(value);if(!resolved||referenced.has(resolved))continue;
  const relative=value.startsWith('/media/')?value.slice(7):path.relative(storage,value);
  if(!/^(uploads|voice|exports)[\\/][\w.-]+$/.test(relative))continue;
  const file=path.resolve(storage,relative);if(!file.startsWith(path.resolve(storage)+path.sep))throw Error('Đường dẫn dọn file ngoài storage');
  await rm(file,{force:true});if(/^voice[\\/]/.test(relative))await rm(file+'.json',{force:true});removed++;
 }return removed;
}
export async function recordPublished(id:string,receipt:{platform:string;postId:string;url:string;publishedAt:string;status:'published';revision:number}){
 const result=await transaction(async cx=>{
  await cx.query('SELECT id FROM drafts WHERE id=? FOR UPDATE',[id]);const d=await detail(id);
  if(d.published&&(d.published as {revision:number}).revision===receipt.revision)return {alreadyPublished:true,files:[] as string[]};
  const pending=d.publishing?.filter(p=>p.revision===receipt.revision)||[];const remaining=d.publishing?.filter(p=>p.revision!==receipt.revision)||[];
  const editInProgress=!!d.state.request&&d.status!=='done';
  if(receipt.revision!==d.output?.id||editInProgress){
   if(!pending.length)throw new Problem(409,'Biên nhận không khớp bản dựng nào đã gửi đăng');
   await cx.query('UPDATE drafts SET publishing=? WHERE id=?',[JSON.stringify(remaining),id]);return {superseded:true,files:pending.flatMap(p=>[p.media,p.file])};
  }
  const files=[...assetsIn(d.output.timeline),...d.sources.map(s=>s.media).filter((x):x is string=>!!x),...(d.export_path?[d.export_path]:[]),...pending.flatMap(p=>[p.media,p.file])];
  await cx.query('UPDATE drafts SET published=?,output=NULL,export_path=NULL,publishing=? WHERE id=?',[JSON.stringify(receipt),JSON.stringify(remaining),id]);
  await cx.query('UPDATE sources SET media=NULL WHERE draft_id=?',[id]);
  await cx.query("UPDATE jobs SET plan=NULL,state=JSON_OBJECT(),events=JSON_ARRAY(),stage='Đã đăng thành công',status='done',progress=100 WHERE draft_id=?",[id]);return {files};
 });
 const {files,...status}=result;return {ok:true,...status,removed:await removeUnused(files)};
}
