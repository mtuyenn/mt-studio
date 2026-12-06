import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {Problem} from '../config/db';

const target=()=>[process.env.TELEGRAM_SSH_HOST||'us4.nodaroo.fun',process.env.TELEGRAM_SSH_PORT||'26902',process.env.TELEGRAM_SSH_USER||'root'].join(':');
const location=()=>path.resolve(process.env.TELEGRAM_CREDENTIAL_FILE||path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'MTStudio','telegram-vps.dpapi'));
async function crypt(value:string,protect:boolean){
 if(process.platform!=='win32')throw new Problem(400,'Lưu mật khẩu hiện hỗ trợ tài khoản Windows trên máy Studio.');
 const script=`Add-Type -AssemblyName System.Security; $inputBytes=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $entropy=[Text.Encoding]::UTF8.GetBytes('MTStudio.Telegram.v1'); $result=[Security.Cryptography.ProtectedData]::${protect?'Protect':'Unprotect'}($inputBytes,$entropy,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($result))`;
 return new Promise<string>((resolve,reject)=>{
  const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='';
  const timer=setTimeout(()=>{child.kill();reject(new Problem(500,'Chưa mở được kho mật khẩu Windows.'));},15000);
  child.stdout.on('data',b=>{out+=b.toString();});child.stderr.resume();
  child.once('error',()=>{clearTimeout(timer);reject(new Problem(500,'Không mở được kho mật khẩu Windows.'));});
  child.once('close',code=>{clearTimeout(timer);code===0?resolve(out.trim()):reject(new Problem(400,'Không giải mã được mật khẩu đã lưu. Hãy nhập lại mật khẩu VPS.'));});
  child.stdin.on('error',()=>{});child.stdin.end(protect?Buffer.from(value).toString('base64'):value);
 });
}
export async function hasTelegramCredential(){try{await readFile(location());return true;}catch{return false;}}
export async function loadTelegramCredential(){
 let cipher:string;try{cipher=await readFile(location(),'utf8');}catch{return null;}
 const saved=JSON.parse(Buffer.from(await crypt(cipher,false),'base64').toString());
 if(saved.target!==target()||typeof saved.password!=='string')return null;
 return saved.password as string;
}
export async function saveTelegramCredential(password:string){
 const cipher=await crypt(JSON.stringify({target:target(),password}),true),file=location(),temp=file+'.'+crypto.randomUUID()+'.tmp';
 await mkdir(path.dirname(file),{recursive:true});await writeFile(temp,cipher,{mode:0o600,flag:'wx'});await rename(temp,file);
}
