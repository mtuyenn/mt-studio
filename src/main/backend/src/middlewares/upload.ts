import multer from 'multer';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {Problem,storage} from '../config/db';
for(const dir of ['uploads','voice','music','exports','templates'])mkdirSync(path.join(storage,dir),{recursive:true});
const extensions:Record<string,string>={'image/jpeg':'.jpg','image/webp':'.webp','image/png':'.png','application/pdf':'.pdf'};
export const upload=(fields:number)=>multer({storage:multer.diskStorage({destination:path.join(storage,'uploads'),filename:(_,f,cb)=>cb(null,crypto.randomUUID()+extensions[f.mimetype])}),limits:{fileSize:12*1024*1024,files:10,fields,fieldSize:250000},fileFilter:(_,f,cb)=>extensions[f.mimetype]?cb(null,true):cb(new Problem(400,'Định dạng tệp chưa hỗ trợ'))});
