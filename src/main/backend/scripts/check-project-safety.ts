import assert from 'node:assert/strict';
import {mock} from 'node:test';
import express from 'express';
import {createServer} from 'node:http';
import {mkdtemp,mkdir,writeFile,readFile,access,readdir,utimes,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import * as actual from '../src/config/db';

const root=await mkdtemp(path.join(os.tmpdir(),'studio-project-safety-')),prefix='safety_'+crypto.randomUUID().replaceAll('-','').slice(0,10)+'_';
const tables=['drafts','jobs','sources','skill','draft_revisions','publication_attempts','telegram_orders','telegram_deliveries','customer_assets'],created:string[]=[];
const rewrite=(q:string)=>q.replace(/\b(drafts|jobs|sources|skill|draft_revisions|publication_attempts|telegram_orders|telegram_deliveries|customer_assets)\b/g,t=>prefix+t);
const db:any={query:(q:string,a?:unknown[])=>actual.db.query(rewrite(q),a),getConnection:async()=>{const c=await actual.db.getConnection();return {query:(q:string,a?:unknown[])=>c.query(rewrite(q),a),beginTransaction:()=>c.beginTransaction(),commit:()=>c.commit(),rollback:()=>c.rollback(),release:()=>c.release()};}};
const rows=async<T=any>(q:string,a:unknown[]=[],c:any=db):Promise<T[]>=>{const [r]=await c.query(q,a);return r;};
const transaction=async<T>(fn:(c:any)=>Promise<T>)=>{const c=await db.getConnection();try{await c.beginTransaction();const v=await fn(c);await c.commit();return v;}catch(e){await c.rollback();throw e;}finally{c.release();}};
let received=0,drop=false;
const postiz=createServer(async(req,res)=>{for await(const chunk of req){}received++;if(drop){req.socket.destroy();return;}res.setHeader('Content-Type','application/json');res.end(JSON.stringify({id:'fixture-'+received}));});
await new Promise<void>(r=>postiz.listen(0,'127.0.0.1',r));let http:ReturnType<typeof createServer>|undefined;
try{
 for(const table of tables){await actual.db.query('CREATE TABLE '+prefix+table+' LIKE '+table);created.push(table);}
 mock.module('../src/config/db.ts',{exports:{...actual,db,rows,transaction,storage:root}});
 const {createDraft,saveVersion,detail,approve}=await import('../src/models/studio');
 const {dispatchApprovedVersion,resolvePublication,recoverPublicationAttempts}=await import('../src/services/integrations');
 const {queueTimelineEdit}=await import('../src/services/editQueue');
 const {restoreRevision,archiveRevision}=await import('../src/services/revisions');
 const {cleanOrphanExports,removeUnused}=await import('../src/services/retention');
 const {claimJob}=await import('../src/jobs/queue');
 const {Capacity}=await import('../src/services/capacity');
 await mkdir(path.join(root,'exports'),{recursive:true});await mkdir(path.join(root,'uploads'),{recursive:true});
 await writeFile(path.join(root,'ecosystem.json'),JSON.stringify({postizUrl:'http://127.0.0.1:'+(postiz.address() as any).port,postizApiKey:'fixture-dummy',postizIntegrationId:'fixture'}));
 const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:[{id:'v',scene:'s',label:'Fixture',start:0,duration:1,offset:0,tsx:'export default function Scene(){return null}',code:'module.exports.default=function(){return null}'}],text:[],voice:[],music:[]}};
 const id=crypto.randomUUID();await createDraft(id,'video','TikTok','auto',[{kind:'text',label:'fixture',extracted:'original source'}],null,undefined,undefined,{name:'Safety fixture',topic:'',preset:'custom'});
 const first=await saveVersion(id,null,'original',timeline,true);await transaction(cx=>archiveRevision(cx,id));const file=path.join(root,'exports','remotion-'+ 'a'.repeat(24)+'.mp4');await writeFile(file,'fixture final bytes');await writeFile(file+'.json',JSON.stringify({quality:'final',frames:1,hash:createHash('sha256').update('fixture final bytes').digest('hex')}));await db.query('UPDATE drafts SET export_path=? WHERE id=?',[file,id]);await approve(id,first.id);
 const d=await detail(id);
 const results=await Promise.allSettled([dispatchApprovedVersion(d,d.output!),dispatchApprovedVersion(d,d.output!)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(received,1,'same revision is posted once');
 await assert.rejects(saveVersion(id,first.id,'blocked',timeline),/lịch đăng/);
 await db.query('UPDATE drafts SET published=? WHERE id=?',[JSON.stringify({revision:first.id}),id]);await assert.rejects(dispatchApprovedVersion(await detail(id),first),/đã đăng/);assert.equal(received,1);
 await db.query('UPDATE drafts SET published=NULL,publishing=NULL WHERE id=?',[id]);await db.query('DELETE FROM publication_attempts WHERE draft_id=?',[id]);drop=true;
 await assert.rejects(dispatchApprovedVersion(await detail(id),(await detail(id)).output!),/Chưa xác định/);assert.equal(received,2);
 const [attempt]=await rows('SELECT * FROM publication_attempts WHERE draft_id=?',[id]);assert.equal(attempt.status,'uncertain');await access(path.join(root,'uploads',path.basename(attempt.media)));await assert.rejects(dispatchApprovedVersion(await detail(id),(await detail(id)).output!));assert.equal(received,2);
 await resolvePublication(id,attempt.id,'not-created');drop=false;
 await db.query("UPDATE publication_attempts SET status='sending' WHERE draft_id=?",[id]);await recoverPublicationAttempts();assert.equal((await rows('SELECT status FROM publication_attempts WHERE draft_id=?',[id]))[0].status,'uncertain');await resolvePublication(id,attempt.id,'not-created');
 console.log('PASS real MySQL + fake Postiz: one concurrent send, posted/scheduled head blocked, lost reply preserves file and uncertain state, restart recovery, explicit reconciliation. No live external post.');

 const edited=await saveVersion(id,first.id,'second',timeline,false,first.id);await removeUnused([file]);await access(file);await db.query('UPDATE drafts SET export_path=NULL WHERE id=?',[id]);const old=new Date(Date.now()-7200000);await utimes(file,old,old);await utimes(file+'.json',old,old);await cleanOrphanExports();await access(file);
 const restored=await restoreRevision(id,first.id,edited.id);assert.equal(restored.caption,'original');assert.equal(restored.approved,0);assert.notEqual(restored.id,first.id);assert.equal((await detail(id)).sources[0].extracted,'original source');
 const head=await detail(id);
 const concurrent=await Promise.allSettled([saveVersion(id,head.output!.id,'manual',timeline),queueTimelineEdit(head,{instruction:'retain this request',expectedRevision:head.output!.id,caption:head.output!.caption},timeline)]);
 assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1,'only one mutation may own the head');
 const after=await detail(id);if(after.status==='queued')assert.equal(after.state.request.instruction,'retain this request');else assert.equal(after.output!.caption,'manual');
 console.log('PASS real MySQL: old revision assets survive immediate cleanup and aged GC; restore creates unapproved head with sources; concurrent manual save/edit cannot erase an accepted request.');

 await db.query("UPDATE jobs SET status='queued' WHERE draft_id=?",[id]);const other=crypto.randomUUID();await createDraft(other,'video','TikTok','auto',[{kind:'text',label:'fixture',extracted:'other'}],null,undefined,undefined,{name:'Safety fixture',topic:'',preset:'custom'});
 const leases=await Promise.all([claimJob('safety-first-'+prefix,id),claimJob('safety-second-'+prefix,other)]);assert.equal(leases.filter(x=>x.claimed).length,1,'default host admits one job across concurrent executions');
 let active=0,max=0;const capacity=new Capacity(2);await Promise.all(Array.from({length:7},()=>capacity.run(async()=>{max=Math.max(max,++active);await new Promise(r=>setTimeout(r,5));active--;})));assert.equal(max,2);
 console.log('PASS global job admission and bounded agent capacity across concurrent callers.');

 const {submit,draftForm}=await import('../src/controllers/ingestion');const {upload}=await import('../src/middlewares/upload');
 const app=express();app.post('/drafts',upload(Object.keys(draftForm.shape).length).array('files',10),submit);app.use(((e:any,req:any,res:any,next:any)=>res.status(400).json({error:'invalid fixture'})) as any);http=app.listen(0,'127.0.0.1');await new Promise<void>(r=>http!.once('listening',r));
 const before=new Set(await readdir(path.join(root,'uploads')));const form=new FormData();form.set('format','invalid');form.set('channel','TikTok');form.append('files',new Blob(['fixture'],{type:'image/png'}),'fixture.png');assert.equal((await fetch('http://127.0.0.1:'+(http.address() as any).port+'/drafts',{method:'POST',body:form})).status,400);assert.deepEqual(new Set(await readdir(path.join(root,'uploads'))),before);
 console.log('PASS rejected multipart upload leaves no new unowned file.');
}finally{
 if(http)await new Promise<void>(r=>http!.close(()=>r()));await new Promise<void>(r=>postiz.close(()=>r()));mock.restoreAll();
 for(const table of created.reverse())await actual.db.query('DROP TABLE '+prefix+table);await actual.db.end();
 assert.equal(path.dirname(root),os.tmpdir());await rm(root,{recursive:true,force:true});
}
