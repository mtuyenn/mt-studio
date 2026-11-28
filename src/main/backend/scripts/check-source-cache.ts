import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile,writeFile,readdir,unlink} from 'node:fs/promises';
import path from 'node:path';
import {db,rows,storage,transaction} from '../src/config/db';
import {fileIdentity,mediaFile} from '../src/services/artifacts';
import type {Source} from '../../../shared/types';
let textCalls=0;
mock.module('../src/services/agents/cli.ts',{exports:{model:process.env.AGY_MODEL||'gemini-3.8-flash-high',ask:async(schema:any,_instructions:string,data:any)=>{if(data.text){textCalls++;return schema.parse({facts:data.text.includes('2 kg')?[{quote:'Khối lượng 2 kg',category:'user-provided'}]:[]});}throw Error('MODEL_CALL_FOR_CHANGED_BYTES');}}});
const {FactExtractorAgent}=await import('../src/services/agents/FactExtractorAgent');
const [original]=await rows<Source>("SELECT * FROM sources WHERE kind='pdf' AND error IS NULL AND analysis->>'$.reader'='antigravity-pdf-v1' LIMIT 1");
assert.ok(original?.extracted,'This check reuses the actual native PDF reading from the real pilot');
const id=crypto.randomUUID(),file=path.join(storage,'uploads','source-cache-check-'+id+'.pdf');let changedHash='';
try{
 await transaction(async cx=>{await cx.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] source cache')",[id]);await cx.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'failed',JSON_OBJECT(),JSON_ARRAY())",[id]);await cx.query("INSERT INTO sources(draft_id,kind,label,media) VALUES (?,'pdf','same PDF, new draft',?)",[id,original.media]);});
 let [s]=await rows<Source>('SELECT * FROM sources WHERE draft_id=?',[id]);
 const cached=await FactExtractorAgent([s],async()=>{});assert.ok(cached.facts.length);assert.ok(cached.facts.every(f=>f.source===s.id),'shared reading must rebind source IDs');
 [s]=await rows<Source>('SELECT * FROM sources WHERE id=?',[s.id]);assert.equal(s.extracted,original.extracted);assert.equal(s.analysis?.pages?.length,original.analysis?.pages?.length);
 await db.query("INSERT INTO sources(draft_id,kind,label,extracted) VALUES (?,'text','data and request','Khối lượng 2 kg. Hãy dùng nền giấy.')",[id]);
 let [text]=await rows<Source>("SELECT * FROM sources WHERE draft_id=? AND kind='text'",[id]);
 const mixed=await FactExtractorAgent([s,text],async()=>{});assert.ok(mixed.facts.some(f=>f.source===text.id&&f.quote==='Khối lượng 2 kg'),'manual subject facts must survive alongside a PDF');
 [text]=await rows<Source>('SELECT * FROM sources WHERE id=?',[text.id]);await FactExtractorAgent([s,text],async()=>{});assert.equal(textCalls,1,'same text should not need another classification');
 await FactExtractorAgent([{...text,extracted:'Hãy dùng nền giấy.'}],async()=>{});assert.equal(textCalls,2,'changed text must be reclassified');
 await writeFile(file,Buffer.concat([await readFile(await mediaFile(original.media!)),Buffer.from('\n% source-cache-byte-check '+id)]));changedHash=await fileIdentity(file);
 await assert.rejects(FactExtractorAgent([{...s,media:'/media/uploads/'+path.basename(file)}],async()=>{}),/MODEL_CALL_FOR_CHANGED_BYTES/,'changed bytes must never borrow an old reading');
 console.log('PASS same PDF across drafts reuses actual native reading with new source IDs; changed bytes require fresh reading; mixed manual facts survive without converting creative instructions to proof; unchanged text classification is reused; no live pilot changed.');
}finally{
 await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);
 await unlink(file).catch(()=>{});
 if(changedHash)for(const name of await readdir(path.join(storage,'uploads')))if(name.startsWith('pdf-'+changedHash.slice(0,24)+'-p')&&/^pdf-[\da-f]+-p\d+\.png$/.test(name))await unlink(path.join(storage,'uploads',name));
 await db.end();
}
