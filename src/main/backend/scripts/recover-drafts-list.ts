/** Read-only data/media audit for the Drafts incident. No schema or row writes.
 * The rejected invisible-index experiment and rollback are recorded in evidence. */
import {db,storage} from '../src/config/db';
import {canonical} from '../src/services/artifacts';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.join(storage,'l4-voiced-pilot/drafts-recovery');
const hash=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
async function fileHash(file:string){const h=createHash('sha256');for await(const chunk of createReadStream(file))h.update(chunk);return h.digest('hex');}
async function files(root:string):Promise<string[]>{const result:string[]=[];for(const e of await readdir(root,{withFileTypes:true})){const file=path.join(root,e.name);if(e.isDirectory())result.push(...await files(file));else if(e.isFile())result.push(file);}return result;}
async function snapshot(){
 const [tables]=await db.query<any[]>('SHOW TABLES');const data=[];
 for(const record of tables){const name=String(Object.values(record)[0]);assert.match(name,/^[a-z_]+$/);const [rows]=await db.query<any[]>('SELECT * FROM `'+name+'`');data.push({table:name,count:rows.length,hash:hash(rows.map(row=>canonical(row)).sort())});}
 const relevant=(await files(storage)).filter(f=>/\.(?:mp4|wav|mp3|png|jpe?g|webp|svg|flac|ogg)$/i.test(f)||/[/\\](?:roughcuts|voice)[/\\].*\.json$/i.test(f)||f===path.join(storage,'l4-voiced-pilot/held-checkpoint.json'));
 const media=[];for(const file of relevant)media.push({file:path.relative(storage,file).replaceAll('\\','/'),hash:await fileHash(file)});
 return {at:new Date().toISOString(),tables:data.sort((a,b)=>a.table.localeCompare(b.table)),files:media.sort((a,b)=>a.file.localeCompare(b.file))};
}
function checkPreserved(before:Awaited<ReturnType<typeof snapshot>>,after:Awaited<ReturnType<typeof snapshot>>){
 assert.deepEqual(after.tables,before.tables,'Every existing table row and JSON payload must remain identical');const map=new Map(after.files.map(f=>[f.file,f.hash]));for(const f of before.files)assert.equal(map.get(f.file),f.hash,'Media/receipt missing or changed: '+f.file);
}
await mkdir(dir,{recursive:true});
try{
 assert.ok(process.argv.includes('--verify'),'Use --verify; this command never applies database changes');
 const baselineFile=path.join(dir,'data-baseline.json');
 const before=JSON.parse(await readFile(baselineFile,'utf8')) as Awaited<ReturnType<typeof snapshot>>;
 const after=await snapshot();checkPreserved(before,after);
 const [indexes]=await db.query<any[]>('SHOW INDEX FROM drafts');
 const [sources]=await db.query<any[]>('SELECT media FROM sources WHERE media IS NOT NULL');
 const media=new Set(before.files.map(f=>f.file));
 assert.ok(sources.every(s=>media.has(s.media.replace('/media/',''))),'Every source media file must be covered by the before/after hashes');
 await writeFile(path.join(dir,'preservation.json'),JSON.stringify({at:new Date().toISOString(),tablesUnchanged:true,filesPreserved:true,allSourceMediaCovered:true,beforeFileCount:before.files.length,afterFileCount:after.files.length,indexes,after},null,2));
 console.log('PASS all',before.tables.length,'tables and',before.files.length,'pre-existing media/receipt files unchanged; every source media file covered');
}finally{await db.end();}
