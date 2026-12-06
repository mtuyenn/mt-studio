import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile,writeFile,readdir,unlink} from 'node:fs/promises';
import path from 'node:path';
import {db,rows,storage,transaction} from '../src/config/db';
import {fileIdentity,mediaFile} from '../src/services/artifacts';
import type {Source} from '../../../shared/types';
let textCalls=0,pdfCalls=0,originalHash='';
mock.module('../src/services/agents/cli.ts',{exports:{model:process.env.AGY_MODEL||'gemini-4-hydrogen-high',ask:async(schema:any,_instructions:string,data:any,_images:unknown,documents:string[])=>{
 if(data.text){textCalls++;return schema.parse({facts:data.text.includes('2 kg')?[{quote:'Khối lượng 2 kg',category:'user-provided'}]:[]});}
 if(data.expectedPages){
  pdfCalls++;
  if(await fileIdentity(documents[0])!==originalHash)throw Error('MODEL_CALL_FOR_CHANGED_BYTES');
  return schema.parse({pages:[{number:1,readable:true,text:'Weight 2 kg',problem:''}],facts:[{page:1,quote:'Weight 2 kg',category:'weight'}]});
 }
 throw Error('Unexpected fixture call');
}}});
const {FactExtractorAgent}=await import('../src/services/agents/FactExtractorAgent');
const id=crypto.randomUUID(),seed=crypto.randomUUID();
const file=path.join(storage,'uploads','source-cache-check-'+id+'.pdf'),changed=file+'.changed.pdf';
const hashes:string[]=[];
try{
 const stream='BT /F1 20 Tf 20 100 Td (Weight 2 kg) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let pdf='%PDF-1.4\n';const offsets=[0];
 for(const [i,object] of objects.entries()){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+object+'\nendobj\n';}
 const start=Buffer.byteLength(pdf);
 pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 await writeFile(file,pdf);originalHash=await fileIdentity(file);hashes.push(originalHash);
 await transaction(async cx=>{
  for(const draft of [seed,id]){
   await cx.query("INSERT INTO drafts(id,format,channel,template,topic) VALUES (?,'video','TikTok','auto','[TEST] source cache')",[draft]);
   await cx.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'failed',JSON_OBJECT(),JSON_ARRAY())",[draft]);
   await cx.query("INSERT INTO sources(draft_id,kind,label,media) VALUES (?,'pdf','synthetic source-cache PDF',?)",[draft,'/media/uploads/'+path.basename(file)]);
  }
 });
 const [original]=await rows<Source>('SELECT * FROM sources WHERE draft_id=?',[seed]);
 await FactExtractorAgent([original],async()=>{});assert.equal(pdfCalls,1);
 let [s]=await rows<Source>('SELECT * FROM sources WHERE draft_id=?',[id]);
 const cached=await FactExtractorAgent([s],async()=>{});assert.equal(pdfCalls,1,'same bytes reuse the current reader receipt across drafts');
 assert.ok(cached.facts.every(f=>f.source===s.id),'shared reading must rebind source IDs');
 [s]=await rows<Source>('SELECT * FROM sources WHERE id=?',[s.id]);assert.equal(s.extracted,'Trang 1\nWeight 2 kg');
 await db.query("INSERT INTO sources(draft_id,kind,label,extracted) VALUES (?,'text','data and request','Khối lượng 2 kg. Hãy dùng nền giấy.')",[id]);
 let [text]=await rows<Source>("SELECT * FROM sources WHERE draft_id=? AND kind='text'",[id]);
 const mixed=await FactExtractorAgent([s,text],async()=>{});assert.ok(mixed.facts.some(f=>f.source===text.id&&f.quote==='Khối lượng 2 kg'));
 [text]=await rows<Source>('SELECT * FROM sources WHERE id=?',[text.id]);await FactExtractorAgent([s,text],async()=>{});assert.equal(textCalls,1);
 await FactExtractorAgent([{...text,extracted:'Hãy dùng nền giấy.'}],async()=>{});assert.equal(textCalls,2);
 await writeFile(changed,Buffer.concat([await readFile(await mediaFile(s.media!)),Buffer.from('\n% changed bytes '+id)]));hashes.push(await fileIdentity(changed));
 await assert.rejects(FactExtractorAgent([{...s,media:'/media/uploads/'+path.basename(changed)}],async()=>{}),/MODEL_CALL_FOR_CHANGED_BYTES/);
 assert.equal(pdfCalls,2);
 console.log('PASS synthetic PDF reading caches across drafts with new source IDs; changed bytes force a new read; manual facts remain separate from creative instructions. No pilot records required. Model responses are fixtures.');
}finally{
 for(const draft of [id,seed]){await db.query('DELETE FROM sources WHERE draft_id=?',[draft]);await db.query('DELETE FROM jobs WHERE draft_id=?',[draft]);await db.query('DELETE FROM drafts WHERE id=?',[draft]);}
 await unlink(file).catch(()=>{});await unlink(changed).catch(()=>{});
 for(const name of await readdir(path.join(storage,'uploads')))if(hashes.some(hash=>name.startsWith('pdf-'+hash.slice(0,24)+'-p'))&&/^pdf-[\da-f]+-p\d+\.png$/.test(name))await unlink(path.join(storage,'uploads',name));
 await db.end();
}
