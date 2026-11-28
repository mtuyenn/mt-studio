import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readdir,access} from 'node:fs/promises';
import path from 'node:path';
import {storage,db} from '../src/config/db';
import {referenceBoard,designPictures,photoRoles} from '../src/services/designPictures';
let seen:any,duplicate=true;
mock.module('../src/services/agents/cli.ts',{exports:{model:'fixture',ask:async(schema:any,_guide:string,input:unknown,photos:string[])=>{
 seen={input,photos};return schema.parse({duplicates:duplicate,reason:'Both use a glass card grid.'});
}}});
const {designOverlap}=await import('../src/services/creative');
try{
 const dir=path.join(storage,'references/analysis');
 const hashes=(await readdir(dir)).filter(f=>/^[a-f0-9]{64}-2\.jpg$/.test(f)).map(f=>f.slice(0,64)).slice(0,8);
 assert.ok(hashes.length);
 const board=await referenceBoard(hashes.map((hash,i)=>({name:'Reference '+i,hash})));assert.ok(board);
 await access(board.file);
 const prior={...board};
 assert.deepEqual(await designPictures(board,[prior]),[board.file,prior.file]);
 assert.deepEqual(photoRoles(1,2,board,1),{sourceIndices:[0],neighborIndices:[1,2],referenceBoard:{index:3,names:board.names},priorStyleIndices:[4]});
 await assert.rejects(designPictures(board,[{...prior,hash:'changed'}]),/đã đổi/);
 const legacy=[{artDirection:'Dark card grid',visualIdentity:null}];
 assert.equal(await designOverlap(undefined,legacy,{},[prior.file]),'Both use a glass card grid.');
 assert.deepEqual(seen.photos,[prior.file]);assert.deepEqual(seen.input.recent,legacy);
 duplicate=false;assert.equal(await designOverlap(undefined,legacy,{},[prior.file]),undefined);
 console.log('PASS reference board ('+hashes.length+' sampled clips), attachment roles, changed bytes rejected, Gemini comparison contract with legacy metadata; model responses are fixtures.');
}finally{await db.end();}
