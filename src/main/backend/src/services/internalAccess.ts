import {timingSafeEqual} from 'node:crypto';
import type {RequestHandler} from 'express';
import {Problem} from '../config/db';
export const internalAccess:RequestHandler=(req,_res,next)=>{
 const expected=Buffer.from(process.env.N8N_STUDIO_TOKEN||''),actual=Buffer.from(req.get('X-Studio-Token')||'');
 if(expected.length<24||actual.length!==expected.length||!timingSafeEqual(expected,actual))throw new Problem(401,'Không có quyền gọi công đoạn nội bộ');next();
};
