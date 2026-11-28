import assert from 'node:assert/strict';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {storage,db} from '../src/config/db';
import {ffmpeg,run} from '../src/config/media';
import {frameSelection} from '../src/services/frameSelection';
const root=path.join(storage,'runtime'),filter=path.join(root,'frame-selection-'+crypto.randomUUID()+'.txt');
try{
 await mkdir(root,{recursive:true});const frames=Array.from({length:150},(_,i)=>i*7);
 await writeFile(filter,'select='+frameSelection(frames));
 const source=path.join(storage,'exports','rough-bc94ab1ab459af27d12a1e54.mp4');
 const result=await run(ffmpeg,['-v','error','-i',source,'-filter_script:v',filter,'-fps_mode','vfr','-f','framemd5','-'],{windowsHide:true,timeout:120000,maxBuffer:2_000_000});
 const selected=result.stdout.split(/\r?\n/).filter(line=>/^0,/.test(line)).map(line=>Number(line.split(',')[2]));
 assert.deepEqual(selected,frames,'must preserve every exact requested decoded frame, beyond the old expression-depth limit');
 console.log('PASS actual FFmpeg extracts all 150 exact requested frames using a shallow expression in a filter file, without dropping evidence or hitting Windows command length.');
}finally{await unlink(filter).catch(()=>{});await db.end();}
