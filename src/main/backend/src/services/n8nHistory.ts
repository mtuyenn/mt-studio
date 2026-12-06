import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);

// This local Studio uses the pinned Docker n8n SQLite store. Never purge a
// workflow globally: only terminal executions carrying this exact draft UUID
// and their error-workflow children qualify. Foreign keys cascade run data.
export const historyCleanupScript=String.raw`
const {DatabaseSync}=require('node:sqlite');
const {createRequire}=require('node:module');
const {parse}=createRequire('/usr/local/lib/node_modules/n8n/package.json')('flatted');
const id=process.argv[1].toLowerCase();if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Invalid draft UUID');
const owners=new Set(JSON.parse(process.argv[2]||'[]').map(String));
const db=new DatabaseSync('/home/node/.n8n/database.sqlite');db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');
try{
 const rows=db.prepare("SELECT e.id,e.status,e.workflowId,d.data FROM execution_entity e LEFT JOIN execution_data d ON d.executionId=e.id WHERE e.workflowId IN ('studio-video-generation','studio-video-errors')").all();
 const owns=(value,seen=new Set())=>{if(!value||typeof value!=='object'||seen.has(value))return false;seen.add(value);if(value.draftId===id&&(value.claimed===true||value.task&&value.runId))return true;return Object.values(value).some(v=>owns(v,seen));};
 const selected=new Set(rows.filter(row=>owners.has(String(row.id))||row.workflowId==='studio-video-generation'&&(row.data||'').includes(id)&&owns(parse(row.data))).map(row=>String(row.id)));
 const related=(value,seen=new Set())=>{if(!value||typeof value!=='object'||seen.has(value))return false;seen.add(value);if(value.execution&&selected.has(String(value.execution.id)))return true;return Object.values(value).some(v=>related(v,seen));};
 for(const row of rows)if(row.data&&row.workflowId==='studio-video-errors'&&!selected.has(String(row.id))){if(related(parse(row.data)))selected.add(String(row.id));}
 const busy=rows.some(row=>selected.has(String(row.id))&&!['success','error','crashed','canceled'].includes(row.status));
 if(busy){db.exec('ROLLBACK');console.log(JSON.stringify({busy:true}));}
 else{for(const key of selected)db.prepare('DELETE FROM execution_entity WHERE id=?').run(key);db.exec('COMMIT');console.log(JSON.stringify({busy:false,removed:selected.size}));}
}catch(error){db.exec('ROLLBACK');throw error;}finally{db.close();}
`;
export async function deleteN8nHistory(id:string,executionIds:string[]=[]){
 const deadline=Date.now()+30000;
 for(;;){
  const result=await exec('docker',['exec','marketing-n8n','node','-e',historyCleanupScript,id,JSON.stringify(executionIds)],{windowsHide:true,timeout:10000,maxBuffer:100000}).catch(()=>{throw Error('Không kết nối được n8n để dọn nhật ký. Bật n8n rồi bấm Xóa lại.');});
  const disposition=JSON.parse(result.stdout.trim());if(!disposition.busy)return disposition.removed as number;
  if(Date.now()>deadline)throw Error('n8n chưa kết thúc execution cũ. Chờ vài giây rồi thử xóa lại.');
  await new Promise(resolve=>setTimeout(resolve,1000));
 }
}
