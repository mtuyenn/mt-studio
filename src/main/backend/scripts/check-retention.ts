import assert from 'node:assert/strict';
import {writeFile,readFile,access,mkdir,rm} from 'node:fs/promises';
import path from 'node:path';
import {db,storage} from '../src/config/db';
import {createDraft,saveVersion,detail,approve} from '../src/models/studio';
import {recordPublished} from '../src/services/retention';
import type {TimelineState} from '../../../shared/types';
import {removeFixtureWorkspace} from './review-fixture';
const one=crypto.randomUUID(),two=crypto.randomUUID(),three=crypto.randomUUID();const file='retention-test-'+crypto.randomUUID()+'.png';const media='/media/uploads/'+file;const location=path.join(storage,'uploads',file);
const timeline:TimelineState={format:'post',channel:'Facebook',template:'auto',fps:30,width:1080,height:1350,color:'#101010',tracks:{visual:[{id:'one',scene:'one',label:'shared source',start:0,duration:1,offset:0,media}],text:[],voice:[],music:[]}};
const receipt={status:'published' as const,platform:'integration-fixture',postId:'fixture',url:'https://example.com/fixture',publishedAt:new Date().toISOString()};
try{
 await writeFile(location,'test-owned fixture');
 for(const id of [one,two]){await createDraft(id,'post','Facebook','auto',[{kind:'image',label:'test-owned shared file',media}]);await saveVersion(id,null,'Fixture',timeline,true);}
 await recordPublished(one,{...receipt,revision:(await detail(one)).output!.id});await access(location); // Other unpublished draft still needs it.
 await recordPublished(two,{...receipt,revision:(await detail(two)).output!.id});await assert.rejects(access(location));
 const [rows]=await db.query<any[]>('SELECT output,published FROM drafts WHERE id IN (?,?)',[one,two]);assert.ok(rows.every(row=>row.output===null&&row.published));
 await writeFile(location,'test-owned newer draft');await createDraft(three,'post','Facebook','auto',[{kind:'image',label:'newer revision fixture',media}]);
 const first=await saveVersion(three,null,'First',timeline,true);
 await db.query('UPDATE drafts SET publishing=? WHERE id=?',[JSON.stringify([{revision:first.id,media,file:location,response:{},createdAt:new Date().toISOString()}]),three]);
 await assert.rejects(saveVersion(three,first.id,'Blocked while scheduled',timeline,false,first.id),(e:any)=>e.status===409);
 // A late receipt can still arrive for an older externally scheduled revision.
 await db.query('UPDATE drafts SET publishing=NULL WHERE id=?',[three]);
 const second=await saveVersion(three,first.id,'Newer unpublished revision',timeline,false,first.id);
 await db.query('UPDATE drafts SET publishing=? WHERE id=?',[JSON.stringify([{revision:first.id,media,file:location,response:{},createdAt:new Date().toISOString()}]),three]);
 const late=await recordPublished(three,{...receipt,revision:first.id});assert.equal(late.superseded,true);assert.equal((await detail(three)).output!.id,second.id);await access(location);
 await recordPublished(three,{...receipt,revision:second.id});await assert.rejects(access(location));
 const videoId=three,folder=path.join(storage,'roughcuts',videoId),final=path.join(storage,'exports','retention-'+videoId+'.mp4');
 await db.query('DELETE FROM sources WHERE draft_id=?',[three]);await db.query('DELETE FROM jobs WHERE draft_id=?',[three]);await db.query('DELETE FROM drafts WHERE id=?',[three]);
 await writeFile(location,'approved video original source');await createDraft(three,'video','TikTok','auto',[{kind:'image',label:'original source',media}]);const v=await saveVersion(three,null,'Fixture',{...timeline,format:'video'},true);
 await mkdir(folder,{recursive:true});await writeFile(path.join(folder,'unused.png'),'sample');
 await assert.rejects(approve(three,v.id),/MP4/);await access(folder);
 await writeFile(final,'fixture export bytes');
 const {createHash}=await import('node:crypto');const hash=createHash('sha256').update('fixture export bytes').digest('hex');
 await writeFile(final+'.json',JSON.stringify({quality:'final',frames:1,hash}));
 await db.query('UPDATE drafts SET export_path=? WHERE id=?',[final,three]);
 await db.query('UPDATE jobs SET plan=?,state=?,events=? WHERE draft_id=?',[JSON.stringify({caption:'retained plan'}),JSON.stringify({render:true,retainedCheckpoint:'source and scene evidence'}),JSON.stringify([{agent:'fixture',message:'retained QA evidence'}]),three]);
 const before=await detail(three);
 await approve(three,v.id);await approve(three,v.id);
 const accepted=await detail(three);assert.equal(accepted.output!.approved,true);assert.equal(accepted.output!.finalized,undefined);
 assert.deepEqual(accepted.output!.timeline,before.output!.timeline);assert.deepEqual(accepted.sources,before.sources);assert.deepEqual(accepted.plan,before.plan);assert.deepEqual(accepted.state,before.state);assert.deepEqual(accepted.events,before.events);
 await access(folder);await access(location);assert.equal(await readFile(final,'utf8'),'fixture export bytes');
 const {savedExport}=await import('../src/services/render');assert.equal(await savedExport(final,1),final);
 const revised=await saveVersion(three,v.id,'Customer requested a caption revision',{...timeline,format:'video'},false,v.id);
 assert.notEqual(revised.id,v.id);assert.equal(revised.number,2);assert.equal(revised.approved,0);await access(location);await access(folder);
 await db.query('UPDATE drafts SET export_path=? WHERE id=?',[final,three]);
 await approve(three,revised.id);const beforePublication=await detail(three);
 const [snapshots]=await db.query<any[]>('SELECT snapshot FROM draft_revisions WHERE draft_id=? AND revision=?',[three,v.id]);assert.deepEqual(snapshots[0].snapshot.state,before.state);
 await recordPublished(three,{...receipt,revision:revised.id});
 const published=await detail(three);assert.equal(published.output!.id,revised.id);assert.equal(published.output!.approved,true);assert.deepEqual(published.plan,before.plan);assert.deepEqual(published.state,beforePublication.state);
 await access(location);await access(folder);assert.equal(await readFile(final,'utf8'),'fixture export bytes');
 console.log('PASS video approval requires a verified MP4, retains source/timeline/plan/checkpoints/workspace, permits a new unapproved revision, and publication keeps editable project data and final bytes.');
 console.log('PASS confirmed publication preserves shared post media until its last reference, and a late receipt cannot delete a newer revision.');
}finally{
 // Only these UUIDs and this test-owned file are ever removed.
 for(const id of [one,two,three]){await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);}
 await removeFixtureWorkspace(storage,three);
 for(const file of [location,path.join(storage,'exports','retention-'+three+'.mp4'),path.join(storage,'exports','retention-'+three+'.mp4.json')])await rm(file,{force:true});
 await db.end();
}
