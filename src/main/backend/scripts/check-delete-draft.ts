import assert from 'node:assert/strict';
import {mock} from 'node:test';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {db,storage} from '../src/config/db';
import {defaultSettings,detail} from '../src/models/studio';
import {withJob,jobSignal,writeJob} from '../src/services/activity';
import {voiceCacheFiles} from '../src/services/voice';

const id=crypto.randomUUID(),other=crypto.randomUUID(),run=crypto.randomUUID(),dispatch=crypto.randomUUID();
const stem='delete-fixture-'+id,workspace=path.join(storage,'roughcuts',id),outside=path.resolve('../../../target',stem+'.txt');
const shared=path.join(storage,'uploads',stem+'-shared.png'),source=path.join(storage,'uploads',stem+'.png'),historyAsset=path.join(storage,'uploads',stem+'-history.png'),final=path.join(storage,'exports',stem+'.mp4');
const phrase='Fixture '+id,voice=voiceCacheFiles(phrase,defaultSettings)[0];
let failUnlink=true;
let executionIds:number[]=[];
const n8n=(script:string,...args:string[])=>execFileSync('docker',['exec','marketing-n8n','node','-e',script,...args],{encoding:'utf8'}).trim();
mock.module('node:fs/promises',{exports:{...fs,rm:async(file:any,options:any)=>{if(path.resolve(String(file))===voice&&failUnlink){failUnlink=false;throw Object.assign(Error('Fixture filesystem busy'),{code:'EBUSY'});}return fs.rm(file,options);}}});
const {deleteDraft}=await import('../src/services/deleteDraft');
try{
 await fs.mkdir(path.join(workspace,'history'),{recursive:true});
 for(const file of [outside,shared,source,historyAsset,final,final+'.json',voice,voice+'.json']){await assert.rejects(fs.access(file));await fs.writeFile(file,'Fixture owned bytes');}
 const sharedFrame=path.join(workspace,'shared-frame.png');await fs.writeFile(sharedFrame,'Shared comparison bytes');
 await fs.writeFile(path.join(workspace,'history','old.json'),JSON.stringify({media:'/media/uploads/'+path.basename(historyAsset)}));
 const timeline={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#336699',tracks:{visual:[],text:[],voice:[{text:phrase,media:'/media/voice/'+path.basename(voice)}],music:[]}};
 await db.query("INSERT INTO drafts(id,format,channel,template,output,export_path) VALUES (?,'video','TikTok','auto',?,?)",[id,JSON.stringify({id:1,number:1,approved:1,caption:'Fixture',timeline}),final]);
 await db.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'running',?,JSON_ARRAY())",[id,JSON.stringify({run,dispatchrun:dispatch,external:outside})]);
 await db.query("INSERT INTO sources(draft_id,kind,label,media) VALUES (?,'image','Fixture',?)",[id,'/media/uploads/'+path.basename(source)]);
 await db.query("INSERT INTO drafts(id,format,channel,template) VALUES (?,'video','TikTok','auto')",[other]);
 await db.query("INSERT INTO jobs(draft_id,status,state) VALUES (?,'failed',?)",[other,JSON.stringify({sharedFrame,shared:'/media/uploads/'+path.basename(shared)})]);
 executionIds=JSON.parse(n8n(`const {DatabaseSync}=require('node:sqlite'),{createRequire}=require('module');const {stringify}=createRequire('/usr/local/lib/node_modules/n8n/package.json')('flatted');const db=new DatabaseSync('/home/node/.n8n/database.sqlite');db.exec('PRAGMA foreign_keys=ON');const add=(workflow,data)=>{const r=db.prepare("INSERT INTO execution_entity(finished,mode,status,workflowId) VALUES (1,'trigger','error',?)").run(workflow);const id=Number(r.lastInsertRowid);db.prepare('INSERT INTO execution_data(executionId,workflowData,data) VALUES (?,?,?)').run(id,'{}',stringify(data));return id;};const main=add('studio-video-generation',{claimed:true,draftId:process.argv[1]});const child=add('studio-video-errors',{execution:{id:String(main)}});const unrelated=add('studio-video-generation',{draftId:process.argv[2]});console.log(JSON.stringify([main,child,unrelated]));db.close();`,id,other));
 await assert.rejects(deleteDraft(id,2),(e:any)=>e.status===409);
 await db.query('UPDATE drafts SET publishing=? WHERE id=?',[JSON.stringify([{revision:1}]),id]);
 await assert.rejects(deleteDraft(id,1),(e:any)=>e.status===409);await db.query('UPDATE drafts SET publishing=NULL WHERE id=?',[id]);
 let entered!:()=>void;const ready=new Promise<void>(r=>entered=r);let drained=false;
 const worker=withJob(id,run,async()=>{entered();await new Promise<void>(resolve=>jobSignal()!.addEventListener('abort',()=>resolve(),{once:true}));await fs.writeFile(path.join(workspace,'late-worker.png'),'Late fixture write');await assert.rejects(writeJob(id,'stage=?',['must not persist']));drained=true;},undefined,'fixture',dispatch);
 const cancelled=assert.rejects(worker,/Đã dừng theo yêu cầu/);
 await ready;
 await assert.rejects(deleteDraft(id,1),(e:any)=>e.status===503);
 await cancelled;assert.equal(drained,true);
 assert.ok((await detail(id)).state.deleteCleanup);
 let lateStarted=false;
 await assert.rejects(withJob(id,run,async()=>{lateStarted=true;},undefined,'late fixture',dispatch),(e:any)=>e.status===409);
 assert.equal(lateStarted,false,'a late task must not start file/model work after deletion fenced its run');
 await fs.access(voice);await assert.rejects(fs.access(source));
 await Promise.all([deleteDraft(id,1),deleteDraft(id,1)]);
 await assert.rejects(detail(id));
 for(const file of [source,historyAsset,final,final+'.json',voice,voice+'.json',path.join(workspace,'late-worker.png'),path.join(workspace,'history','old.json')])await assert.rejects(fs.access(file),{code:'ENOENT'},'Still exists: '+file);
 for(const file of [outside,shared,sharedFrame])await fs.access(file);
 for(const table of ['drafts','sources','jobs']){const [rows]=await db.query<any[]>('SELECT COUNT(*) n FROM '+table+' WHERE '+(table==='drafts'?'id':'draft_id')+'=?',[id]);assert.equal(rows[0].n,0);}
 assert.equal((await deleteDraft(id,1) as any).alreadyDeleted,true);
 const remaining=JSON.parse(n8n(`const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('/home/node/.n8n/database.sqlite',{readOnly:true});console.log(JSON.stringify(JSON.parse(process.argv[1]).map(id=>!!db.prepare('SELECT id FROM execution_entity WHERE id=?').get(id))));db.close();`,JSON.stringify(executionIds)));
 assert.deepEqual(remaining,[false,false,true],'only this draft execution and its error-workflow child are purged');
 console.log('PASS draft deletion: revision/publication guards, cancellation and drain, late file cleanup, retry after unlink failure, complete DB removal, shared/outside files preserved, idempotent replay');
}finally{
 if(executionIds.length)n8n(`const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('/home/node/.n8n/database.sqlite');db.exec('PRAGMA foreign_keys=ON');for(const id of JSON.parse(process.argv[1]))db.prepare('DELETE FROM execution_entity WHERE id=?').run(id);db.close();`,JSON.stringify(executionIds));
 for(const draft of [id,other]){await db.query('DELETE FROM sources WHERE draft_id=?',[draft]);await db.query('DELETE FROM jobs WHERE draft_id=?',[draft]);await db.query('DELETE FROM drafts WHERE id=?',[draft]);}
 for(const file of [outside,shared,source,historyAsset,final,final+'.json',voice,voice+'.json'])await fs.rm(file,{force:true});
 assert.equal(path.dirname(workspace),path.resolve(storage,'roughcuts'));await fs.rm(workspace,{recursive:true,force:true});await db.end();
}
