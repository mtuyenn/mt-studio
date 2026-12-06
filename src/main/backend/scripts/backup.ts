import {createBackup,verifyBackup} from '../src/services/backup';
import {downloadBackupFromVps} from '../src/services/remoteBackup';
import {db} from '../src/config/db';
import {studioFetch} from './studio-fetch.mjs';
import {stopTelegramConnection} from '../src/services/telegramConnection';
async function waitForBackup(){
 const until=Date.now()+2*60*60*1000;let reported=-1;
 while(Date.now()<until){const response=await studioFetch((process.env.PUBLIC_API||'http://127.0.0.1:4000')+'/api/backups');if(!response.ok)throw Error('Backup status HTTP '+response.status);const status=await response.json();
  if(!status.running){if(status.lastError)throw Error(status.lastError);if(!status.manifest||status.independentDestination&&!status.independentVerified)throw Error('Bản backup độc lập chưa được xác minh');return {directory:status.root+'/'+status.latest,files:Object.keys(status.manifest.files).length,tables:status.manifest.tables.length,independentCopy:status.independentVerified};}
  const p=status.progress?.totalBytes?Math.floor(status.progress.sentBytes/status.progress.totalBytes*20)*5:-1;if(p>=0&&p!==reported){reported=p;console.log('Encrypted backup upload: '+p+'%');}await new Promise(r=>setTimeout(r,3000));
 }throw Error('Backup tiếp tục chạy; kiểm tra trạng thái trên Studio');
}
try{
 if(process.argv[2]==='--wait')console.log(await waitForBackup());
 else if(process.argv[2]==='--verify')console.log(await verifyBackup(process.argv[3]));
 else if(process.argv[2]==='--download')console.log(await downloadBackupFromVps(process.argv[3],process.argv[4]));
 else if(process.argv[2]==='--offline'){
  if((await fetch((process.env.PUBLIC_API||'http://127.0.0.1:4000')+'/api/health').catch(()=>null))?.ok)throw Error('Dừng API trước khi dùng --offline; khi API chạy hãy dùng backup.ts không có tùy chọn');
  console.log(await createBackup());
 }else{
  const response=await studioFetch((process.env.PUBLIC_API||'http://127.0.0.1:4000')+'/api/backups',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const value=await response.json();if(!response.ok)throw Error(value.error||'Backup HTTP '+response.status);console.log(response.status===202?await waitForBackup():value);
 }
}finally{stopTelegramConnection();await db.end();}
