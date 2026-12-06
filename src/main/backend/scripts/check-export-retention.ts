import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {mkdtemp,mkdir,writeFile,readFile,access,utimes,rm,symlink} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import * as actual from '../src/config/db';

const root=await mkdtemp(path.join(os.tmpdir(),'studio-export-retention-'));
const cx=await actual.db.getConnection();
const tables=['draft_revisions','publication_attempts','drafts','jobs','sources','skill','telegram_orders','telegram_deliveries','customer_assets'];
const prefix='gc_'+crypto.randomUUID().replaceAll('-','').slice(0,10)+'_';
const sql=(query:string)=>query.replace(/\b(draft_revisions|publication_attempts|drafts|jobs|sources|skill|telegram_orders|telegram_deliveries|customer_assets)\b/g,table=>prefix+table);
const rows=async<T>(query:string,args:unknown[]=[])=>{const [data]=await cx.query(sql(query),args);return data as T[];};
mock.module('../src/config/db.ts',{exports:{...actual,storage:root,rows}});
const {cleanOrphanExports}=await import('../src/services/retention');
const {useExportStorage,cleanExportStorage}=await import('../src/services/exportStorage');
const exportsRoot=path.join(root,'exports'),ranges=path.join(exportsRoot,'ranges');
const old=new Date(Date.now()-2*60*60*1000),id=crypto.randomUUID();
const file=(n:number,extension='.mp4')=>path.join(exportsRoot,'remotion-'+n.toString(16).padStart(24,'0')+extension);
const range=(n:number)=>path.join(ranges,n.toString(16).padStart(64,'0')+'.mp4');
async function put(file:string,text='fixture',aged=true){await mkdir(path.dirname(file),{recursive:true});await writeFile(file,text);if(aged)await utimes(file,old,old);return file;}
const exists=(file:string)=>access(file).then(()=>true,()=>false);
const created:string[]=[];
try{
 for(const table of tables){await cx.query('CREATE TEMPORARY TABLE '+prefix+table+' LIKE '+table);created.push(table);}
 const live=file(1),delivered=file(2),orphan=file(3),young=file(4),dangling=file(5)+'.json';
 const liveRange=range(1),unusedRange=range(2),youngRange=range(3);
 const ownedWorkspace=path.join(root,'roughcuts',id),orphanWorkspace=path.join(root,'roughcuts',crypto.randomUUID()),sharedWorkspace=path.join(root,'roughcuts',crypto.randomUUID());
 await put(path.join(ownedWorkspace,'owned.png'));await put(path.join(orphanWorkspace,'unused.png'));const sharedPicture=await put(path.join(sharedWorkspace,'shared.png'));
 for(const directory of [ownedWorkspace,orphanWorkspace,sharedWorkspace])await utimes(directory,old,old);
 await put(live,'approved original bytes');await put(delivered,'customer delivery bytes');
 await put(liveRange);await put(liveRange+'.json','{}');
 await put(unusedRange);await put(unusedRange+'.json','{}');
 await put(youngRange);await put(youngRange+'.json','{}');
 const receipt=JSON.stringify({ranges:[{file:liveRange}]});await put(live+'.json',receipt);
 await put(orphan);await put(orphan+'.json','{}');await put(dangling,'{}');
 await put(young,'new export awaiting commit',false);await put(young+'.json',JSON.stringify({ranges:[{file:youngRange}]}));
 const arbitrary=await put(path.join(exportsRoot,'customer-original.mp4'));
 const unrecordedTelegram=await put(path.join(exportsRoot,'telegram-'+id+'-1.mp4'));
 await cx.query(sql("INSERT INTO drafts(id,format,channel,template,export_path,output) VALUES (?,'video','TikTok','auto',?,?)"),[id,live,JSON.stringify({approved:true,finalized:{hash:'fixture'}})]);
 await cx.query(sql("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'done',?,JSON_ARRAY())"),[id,JSON.stringify({retainedPicture:sharedPicture})]);
 await cx.query(sql('INSERT INTO telegram_deliveries(order_id,revision,file,hash,width,height,seconds) VALUES (?,1,?,?,1080,1920,1)'),[crypto.randomUUID(),delivered,'0'.repeat(64)]);
 const work=path.join(exportsRoot,'work-Ab12cd');await put(path.join(work,'incomplete.tmp'));await utimes(work,old,old);
 const external=await put(path.join(root,'outside','keep.mp4'));
 const link=path.join(exportsRoot,'work-Zz12ab');await symlink(path.dirname(external),link,'junction');
 const first=await cleanOrphanExports();assert.ok(first&&!first.skipped);
 for(const candidate of [orphan,orphan+'.json',dangling,unusedRange,unusedRange+'.json',work,orphanWorkspace])assert.equal(await exists(candidate),false,candidate);
 for(const candidate of [live,delivered,liveRange,liveRange+'.json',young,youngRange,arbitrary,unrecordedTelegram,external,link,ownedWorkspace,sharedPicture])assert.equal(await exists(candidate),true,candidate);
 assert.equal(await readFile(live,'utf8'),'approved original bytes');assert.equal(await readFile(delivered,'utf8'),'customer delivery bytes');
 const busy=await put(file(7));await cx.query(sql("UPDATE jobs SET status='running' WHERE draft_id=?"),[id]);
 assert.equal((await cleanOrphanExports())?.skipped,true);await access(busy);
 await cx.query(sql("UPDATE jobs SET status='done' WHERE draft_id=?"),[id]);
 await useExportStorage(async()=>{assert.equal(await cleanOrphanExports(),undefined);await access(busy);});
 let entered!:()=>void,release!:()=>void;const ready=new Promise<void>(r=>entered=r),hold=new Promise<void>(r=>release=r);
 const sweeping=cleanExportStorage(async()=>{entered();await hold;});await ready;
 let reading=false;const reader=useExportStorage(async()=>{reading=true;});await Promise.resolve();assert.equal(reading,false);release();await sweeping;await reader;assert.equal(reading,true);
 const pending=await put(file(8));await writeFile(live+'.json','{broken');
 await assert.rejects(cleanOrphanExports(),SyntaxError);await access(pending);
 await writeFile(live+'.json',receipt);await cleanOrphanExports();assert.equal(await exists(busy),false);assert.equal(await exists(pending),false);
 await rm(exportsRoot,{recursive:true,force:true});
 const abandoned=path.join(root,'roughcuts',crypto.randomUUID());await put(path.join(abandoned,'old.png'));await utimes(abandoned,old,old);
 await cleanOrphanExports();assert.equal(await exists(abandoned),false,'orphan workspaces are collected even without an exports directory');await access(ownedWorkspace);await access(sharedPicture);
 console.log('PASS actual MySQL references and filesystem GC: final/delivery bytes, receipt dependencies, young files, owned/shared workspaces, unknown files and links survive; orphan media/receipts/ranges/workspaces are removed; active jobs/renders and corrupt receipts prevent unsafe cleanup.');
}finally{
 for(const table of created.reverse())await cx.query('DROP TEMPORARY TABLE '+prefix+table);
 cx.release();await actual.db.end();await rm(root,{recursive:true,force:true});
}
