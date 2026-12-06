import {randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import type {RequestHandler} from 'express';
import {storage,origin} from '../config/db';
import {protectPrivateFile} from './privateFiles';

export const adminKeyFile=path.join(storage,'runtime','admin.key');
let key:string;
export async function initializeAdminAccess(){
 await mkdir(path.dirname(adminKeyFile),{recursive:true});
 try{await writeFile(adminKeyFile,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
 key=(await readFile(adminKeyFile,'utf8')).trim();if(!/^[a-f0-9]{64}$/.test(key))throw Error('Khóa quản trị không hợp lệ');
 await protectPrivateFile(adminKeyFile);
}
const equal=(a:string,b:string)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
export const requireAdmin:RequestHandler=(req,res,next)=>{
 if(req.path==='/health')return next();
 if(req.path.startsWith('/internal/'))return next(); // Internal router validates its own n8n key.
 if(!key||!equal(req.get('X-Studio-Admin')||'',key))return res.status(401).json({error:'Mở Studio trên máy chủ để quản trị'});
 next();
};
export function scenePolicy(render=false){
 const bases=[origin,process.env.WEB_ORIGIN||'http://127.0.0.1:3000','http://localhost:3000'];
 const urls=(suffix:string)=>bases.map(base=>base+suffix).join(' ');
 return `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-eval' ${render?"'unsafe-inline'":''} ${urls(render?'/studio/render/':'/studio/player.js')}; style-src 'unsafe-inline' ${urls('/media/')}; img-src data: blob: ${urls('/media/')} ${urls('/studio/render/favicon.ico')}; media-src ${render?'':'data: '}blob: ${urls('/media/')}; font-src data: ${urls('/media/')}; connect-src ${urls('/media/')} ${render?'http://localhost:*/proxy http://127.0.0.1:*/proxy':''}; worker-src blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`;
}
