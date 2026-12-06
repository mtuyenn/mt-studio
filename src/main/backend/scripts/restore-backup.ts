import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {verifyBackup} from '../src/services/backup';
import {db as appDB} from '../src/config/db';
import mysql from 'mysql2/promise';
const db=mysql.createPool({host:process.env.MYSQL_HOST||'127.0.0.1',port:Number(process.env.MYSQL_PORT||3307),user:process.env.RESTORE_MYSQL_USER||process.env.MYSQL_USER||'studio',password:process.env.RESTORE_MYSQL_PASSWORD||process.env.MYSQL_PASSWORD||'studio_local',database:process.env.MYSQL_DATABASE||'marketing',timezone:'Z'});
const [backup,targetDatabase,targetStorage]=process.argv.slice(2);
try{
 if(!backup||!/^studio_restore_[a-z0-9_]+$/.test(targetDatabase||'')||!targetStorage)throw Error('Dùng: restore-backup.ts <backup> <studio_restore_ten_moi> <thu_muc_storage_moi>');
 await verifyBackup(backup);
 const [existing]=await db.query<any[]>('SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME=?',[targetDatabase]);if(existing.length)throw Error('Chỉ khôi phục vào database mới, không ghi đè dữ liệu');
 await mkdir(targetStorage,{recursive:false});
 await db.query('CREATE DATABASE `'+targetDatabase+'` CHARACTER SET utf8mb4');const cx=await db.getConnection();
 try{
  await cx.query('USE `'+targetDatabase+'`');await cx.query('SET FOREIGN_KEY_CHECKS=0');
  const manifest=JSON.parse(await readFile(path.join(backup,'manifest.json'),'utf8'));
  const relocate=(value:any):any=>typeof value==='string'&&value.toLowerCase().startsWith((manifest.sourceStorage+path.sep).toLowerCase())?path.join(path.resolve(targetStorage),path.relative(manifest.sourceStorage,value)):Array.isArray(value)?value.map(relocate):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,relocate(v)])):value;
  const tables=JSON.parse(await readFile(path.join(backup,'database.json'),'utf8'));
  for(const [name,table] of Object.entries(tables) as [string,any][]){
   if(!/^[a-z][a-z0-9_]*$/.test(name))throw Error('Invalid table');await cx.query(table.ddl);
   for(const row of table.data){const fields=Object.keys(row);const values=fields.map(key=>{const value=relocate(row[key]);const column=table.columns?.find((c:any)=>c.Field===key);return value&&/^(datetime|timestamp)/i.test(column?.Type||'')?new Date(value):value&&typeof value==='object'?JSON.stringify(value):value;});await cx.query('INSERT INTO `'+name+'` ('+fields.map(k=>'`'+k+'`').join(',')+') VALUES ('+fields.map(()=>'?').join(',')+')',values);}
  }
  for(const file of Object.keys(manifest.files))if(file.startsWith('storage/')){const relative=file.slice(8),target=path.resolve(targetStorage,relative);if(!target.startsWith(path.resolve(targetStorage)+path.sep))throw Error('Invalid file');await mkdir(path.dirname(target),{recursive:true});if(file.endsWith('.json')){const original=await readFile(path.join(backup,file));let value;try{value=JSON.parse(original.toString());}catch{value=undefined;}if(value!==undefined)await writeFile(target,JSON.stringify(relocate(value)),{flag:'wx'});else await copyFile(path.join(backup,file),target);}else await copyFile(path.join(backup,file),target);}
  console.log('Restored verified backup to new database '+targetDatabase+' and '+path.resolve(targetStorage));
 }finally{await cx.query('SET FOREIGN_KEY_CHECKS=1');cx.release();}
}finally{await db.end();await appDB.end();}
