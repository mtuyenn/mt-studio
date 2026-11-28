import {readdir,readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {db,rows} from './db';
const conn=await db.getConnection();
try {
 const [lock]=await rows<{ok:number}>("SELECT GET_LOCK('studio_migrate',30) ok",[],conn);
 if(!lock.ok)throw Error('Migration lock timeout');
 await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(150) PRIMARY KEY, applied TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
 for(const file of (await readdir('migrations')).filter(x=>x.endsWith('.sql')).sort()){
  if((await rows('SELECT name FROM schema_migrations WHERE name=?',[file],conn)).length)continue;
  if(file==='005_video_pipeline.sql'){
   const backup:Record<string,unknown>={};
   const [tables]=await conn.query('SHOW TABLES');
   for(const record of tables as Record<string,string>[]){const name=Object.values(record)[0];if(!/^[a-z_]+$/.test(name))throw Error('Unexpected table');const [ddl]=await conn.query('SHOW CREATE TABLE `'+name+'`');const [data]=await conn.query('SELECT * FROM `'+name+'`');backup[name]={ddl,data};}
   const dir=path.resolve('../../../target');await mkdir(dir,{recursive:true});const location=path.join(dir,'database-before-pipeline-'+Date.now()+'.json');await writeFile(location,JSON.stringify(backup),{flag:'wx'});console.log('Database backup:',location);
  }
  const sql=await readFile('migrations/'+file,'utf8');
  for(const statement of sql.split(';').filter(x=>x.trim()))await conn.query(statement);
  await conn.query('INSERT INTO schema_migrations(name) VALUES (?)',[file]);console.log('Applied',file);
 }
} finally {await conn.query("SELECT RELEASE_LOCK('studio_migrate')");conn.release();await db.end();}
