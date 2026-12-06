import {readFile,readdir,lstat,realpath,rm,rmdir} from 'node:fs/promises';
import path from 'node:path';
import {db,rows,transaction,storage,Problem} from '../config/db';
import {detail} from '../models/studio';
import {cancelJob,drainJob} from './activity';
import {removeUnused,referencedAssets} from './retention';
import {voiceCacheFiles} from './voice';
import {draftWorkspace} from './render';
import {deleteN8nHistory} from './n8nHistory';

const normalize=(p:string)=>process.platform==='win32'?p.toLowerCase():p;
function asset(value:string){const file=value.startsWith('/media/')?path.resolve(storage,value.slice(7)):path.isAbsolute(value)?path.resolve(value):'';return file&&normalize(file).startsWith(normalize(path.resolve(storage)+path.sep))?file:null;}
const deleting=new Map<string,Promise<unknown>>();
export function deleteDraft(id:string,expectedRevision:number|null){
 const current=deleting.get(id);if(current)return current;
 const pending=erase(id,expectedRevision).finally(()=>deleting.delete(id));deleting.set(id,pending);return pending;
}
async function erase(id:string,expectedRevision:number|null){
 const owner=await transaction(async cx=>{
  const [d]=await rows<any>('SELECT d.output,d.published,d.publishing,j.state FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.id=? FOR UPDATE',[id],cx);
  if(!d)return null;
  if(d.published||d.publishing?.length)throw new Problem(409,'Không thể xóa bản đang đăng hoặc đã đăng. Hãy xử lý lịch đăng trước.');
  if((d.output?.id??null)!==expectedRevision)throw new Problem(409,'Bản dựng đã thay đổi. Mở lại trước khi xóa.');
  if(d.state.deleteCleanup)return d.state.deleteCleanup.run as string;
  const others=await rows<any>("SELECT draft_id FROM jobs WHERE draft_id<>? AND status IN ('running','queued') LIMIT 1",[id],cx);
  if(others.length)throw new Problem(409,'Đang có bản nháp khác được dựng. Chờ tác vụ đó hoàn tất rồi xóa để bảo vệ tài nguyên dùng chung.');
  const run=d.state.run||'';
  await cx.query("UPDATE jobs SET status='failed',stage='Đang xóa bản nháp',error=NULL,state=JSON_SET(state,'$.run',?,'$.dispatchrun',?,'$.stopreason','deleting','$.deleteCleanup',CAST(? AS JSON)) WHERE draft_id=?",[crypto.randomUUID(),crypto.randomUUID(),JSON.stringify({run}),id]);
  cancelJob(id,run);return run;
 });
 if(owner===null)return {deleted:true,alreadyDeleted:true};
 await drainJob(id,owner);
 const d=await detail(id),files=new Set<string>(d.state.deleteCleanup.files||[]);
 const visit=(value:any,key='')=>{
  if(typeof value==='string'){
   const file=asset(value);if(file)files.add(file);
   if(['line','text','spoken','narration'].includes(key)&&value.length<60000)for(const candidate of voiceCacheFiles(value,d.brand,key==='spoken'?value:undefined))files.add(candidate);
  }else if(value&&typeof value==='object')for(const [k,item]of Object.entries(value))visit(item,k);
 };
 visit([d.sources,d.output,d.plan,d.state,d.publishing,d.channelProfile]);
 if(d.export_path){files.add(d.export_path);files.add(d.export_path+'.json');}
 const workspace=draftWorkspace(id),workspaceFiles:string[]=[],directories:string[]=[];
 const real=await realpath(workspace).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return null;});
 if(real){
  if(normalize(path.relative(await realpath(storage),real))!==normalize(path.join('roughcuts',id)))throw new Problem(409,'Thư mục bản nháp không nằm trong storage hợp lệ');
  async function walk(dir:string){
   for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isSymbolicLink()||(await lstat(file)).isSymbolicLink())throw new Problem(409,'Không xóa qua liên kết thư mục');if(entry.isDirectory())await walk(file);else if(entry.isFile()){workspaceFiles.push(file);if(entry.name.endsWith('.json'))try{visit(JSON.parse(await readFile(file,'utf8')));}catch(e){if(!(e instanceof SyntaxError))throw e;}}}
   directories.push(dir);
  }
  await walk(workspace);
 }
 // Preserve the complete manifest until every unlink succeeds, so retry resumes.
 await db.query("UPDATE jobs SET state=JSON_SET(state,'$.deleteCleanup.files',CAST(? AS JSON)) WHERE draft_id=?",[JSON.stringify([...files]),id]);
 try{
  const removedExecutions=await deleteN8nHistory(id,d.state.workflowExecutionId?[String(d.state.workflowExecutionId)]:[]);
  const referenced=await referencedAssets({excludeDraft:id});
  const shared=(file:string)=>[...referenced].some(ref=>normalize(file)===ref||normalize(file).startsWith(ref+path.sep));
  let sharedFiles=0;
  for(const file of workspaceFiles){if(shared(file)){sharedFiles++;continue;}await rm(file,{force:true});}
  for(const dir of directories)await rmdir(dir).catch((e:NodeJS.ErrnoException)=>{if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code||''))throw e;});
  const removed=await removeUnused([...files],{excludeDraft:id});
  await transaction(async cx=>{await cx.query('SELECT draft_id FROM jobs WHERE draft_id=? FOR UPDATE',[id]);await cx.query('UPDATE telegram_orders SET draft_id=NULL WHERE draft_id=?',[id]);await cx.query('DELETE FROM sources WHERE draft_id=?',[id]);await cx.query('DELETE FROM jobs WHERE draft_id=?',[id]);await cx.query('DELETE FROM drafts WHERE id=?',[id]);});
  return {deleted:true,removedFiles:removed+workspaceFiles.length-sharedFiles,preservedSharedFiles:sharedFiles,removedExecutions};
 }catch(error){throw new Problem(503,'Chưa dọn xong bản nháp; tác vụ đã dừng an toàn. Bấm Xóa lại để tiếp tục. '+(error as Error).message);}
}
