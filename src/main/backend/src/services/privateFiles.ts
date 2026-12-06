import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {chmod} from 'node:fs/promises';
const run=promisify(execFile);
export async function protectPrivateFile(file:string,directory=false){
 if(process.platform!=='win32'){await chmod(file,directory?0o700:0o600);return;}
 const identity=await run('whoami',['/user','/fo','csv','/nh'],{windowsHide:true});
 const sid=identity.stdout.match(/S-1-[\d-]+/)?.[0];if(!sid)throw Error('Không xác định được chủ sở hữu file riêng');
 const rights=directory?'(OI)(CI)(F)':'(F)';
 await run('icacls',[file,'/inheritance:r','/grant:r','*'+sid+':'+rights,'*S-1-5-18:'+rights],{windowsHide:true});
}
