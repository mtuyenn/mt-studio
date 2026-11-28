import assert from 'node:assert/strict';
import {writeFile,access} from 'node:fs/promises';
import path from 'node:path';
import {db,storage} from '../src/config/db';
import {createDraft,saveVersion,detail} from '../src/models/studio';
import {recordPublished} from '../src/services/retention';
import type {TimelineState} from '../../../shared/types';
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
 const second=await saveVersion(three,first.id,'Newer unpublished revision',timeline,false,first.id);
 const late=await recordPublished(three,{...receipt,revision:first.id});assert.equal(late.superseded,true);assert.equal((await detail(three)).output!.id,second.id);await access(location);
 await recordPublished(three,{...receipt,revision:second.id});await assert.rejects(access(location));
 console.log('PASS confirmed publication removes unused files and preserves shared media until last draft is published');
 console.log('PASS a late publication receipt cannot delete a newer unpublished revision');
}finally{
 // Only these UUIDs and this test-owned file are ever removed.
 for(const id of [one,two,three]){await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);}
 await db.end();
}
