import assert from 'node:assert/strict';
import {mock} from 'node:test';
import * as config from '../src/config/db';
const cx=await config.db.getConnection();
const prefix='rv_'+crypto.randomUUID().replaceAll('-','').slice(0,12)+'_';
try{
 await cx.query('CREATE TEMPORARY TABLE '+prefix+'drafts LIKE drafts');
 await cx.query('CREATE TEMPORARY TABLE '+prefix+'jobs LIKE jobs');
 await cx.query('SET SESSION sort_buffer_size=32768');
 const query=(sql:string,args?:unknown[])=>cx.query(sql.replace(/\b(draft_revisions|publication_attempts|drafts|jobs)\b/g,table=>prefix+table),args);
 mock.module('../src/config/db.ts',{exports:{...config,db:{query}}});
 const {recentVisuals}=await import('../src/services/creative');
 const ids:string[]=[];
 for(let i=0;i<10;i++){
  const id=crypto.randomUUID();ids.push(id);
  await query("INSERT INTO drafts(id,format,channel,template,output,channel_profile,created) VALUES (?,'video','TikTok','auto',?,?,?)",[id,JSON.stringify({caption:'Caption '+i,padding:'x'.repeat(700000)}),JSON.stringify({name:'Large-output fixture',preset:'custom'}),new Date(Date.UTC(2026,0,1,0,0,i))]);
  await query("INSERT INTO jobs(draft_id,status,plan) VALUES (?,'done',?)",[id,JSON.stringify({visualIdentity:{concept:'Concept '+i},artDirection:'Direction '+i})]);
 }
 const recent=await recentVisuals({id:crypto.randomUUID(),format:'video',channel:'TikTok',channelProfile:{name:'Large-output fixture',preset:'custom'},skill:null} as any);
 assert.deepEqual(recent.map(r=>r.id),ids.slice(2).reverse());
 assert.deepEqual(recent.map(r=>r.topic),Array.from({length:8},(_,i)=>'Caption '+(9-i)));
 assert.equal(recent[0].visualIdentity.concept,'Concept 9');
 assert.equal(recent[0].artDirection,'Direction 9');
 console.log('PASS recent visuals: 700KB outputs, 32KB MySQL sort buffer, correct eight newest items and design context');
}finally{await cx.query('DROP TEMPORARY TABLE IF EXISTS '+prefix+'jobs,'+prefix+'drafts');cx.release();await config.db.end();}
