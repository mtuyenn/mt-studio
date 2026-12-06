import multer from 'multer';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {Problem,storage} from '../config/db';
import {rm} from 'node:fs/promises';
import {uploadingFiles} from '../services/uploadFiles';
import type {Request,RequestHandler} from 'express';
for(const dir of ['uploads','voice','music','exports','templates'])mkdirSync(path.join(storage,dir),{recursive:true});
const extensions:Record<string,string>={'image/jpeg':'.jpg','image/webp':'.webp','image/png':'.png','application/pdf':'.pdf'};
export const upload=(fields:number)=>{
 const owners=new WeakMap<Request,Set<string>>();
 const parser=multer({storage:multer.diskStorage({destination:path.join(storage,'uploads'),filename:(req,f,cb)=>{const name=crypto.randomUUID()+extensions[f.mimetype];const file=path.join(storage,'uploads',name);uploadingFiles.add(file);const owned=owners.get(req)||new Set<string>();owned.add(file);owners.set(req,owned);cb(null,name);}}),limits:{fileSize:12*1024*1024,files:10,fields,fieldSize:250000},fileFilter:(_,f,cb)=>extensions[f.mimetype]?cb(null,true):cb(new Problem(400,'Định dạng tệp chưa hỗ trợ'))});
 const wrap=(handler:RequestHandler):RequestHandler=>(req,res,next)=>{
  req.once('aborted',()=>{for(const file of owners.get(req)||[])uploadingFiles.delete(file);owners.delete(req);});
  handler(req,res,error=>{
   const files=req.file?[req.file]:Array.isArray(req.files)?req.files:Object.values(req.files||{}).flat();
   const release=()=>{for(const file of owners.get(req)||[])uploadingFiles.delete(file);owners.delete(req);};
   if(error){release();void Promise.all(files.map(f=>rm(f.path,{force:true}))).then(()=>next(error),next);return;}
   res.once('finish',()=>{release();if(res.statusCode>=400)void Promise.all(files.map(f=>rm(f.path,{force:true}))).catch(console.error);});
   req.once('aborted',release);next();
  });
 };
 return {single:(name:string)=>wrap(parser.single(name)),array:(name:string,max?:number)=>wrap(parser.array(name,max))};
};
