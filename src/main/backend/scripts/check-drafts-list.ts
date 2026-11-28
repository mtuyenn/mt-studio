import assert from 'node:assert/strict';
import {db} from '../src/config/db';
import {listDrafts} from '../src/models/studio';
// Read-only regression on the existing list boundary. No fixture draft or writes.
try{
 const [ids]=await db.query<any[]>(`SELECT d.id FROM drafts d JOIN jobs j ON j.draft_id=d.id ORDER BY d.created DESC,d.id DESC`);
 const [values]=await db.query<any[]>(`SELECT d.id,d.format,d.channel,d.topic,d.created,j.status,j.stage,j.progress,j.error,d.published,JSON_UNQUOTE(JSON_EXTRACT(d.output,'$.caption')) title,JSON_EXTRACT(d.output,'$.approved') approved FROM drafts d JOIN jobs j ON j.draft_id=d.id`);
 const expected=ids.map(row=>values.find(value=>value.id===row.id));
 assert.deepEqual(await listDrafts(),expected,'list retains every field, full captions, JSON/null types and descending created/id order');
 console.log('PASS existing listDrafts boundary:',expected.length,'unchanged full responses/order; no row writes');
}finally{await db.end();}
