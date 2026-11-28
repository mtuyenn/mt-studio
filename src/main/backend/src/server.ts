import express,{type ErrorRequestHandler} from 'express';
import path from 'node:path';
import {ZodError} from 'zod';
import multer from 'multer';
import {api} from './routes/api';
import {port,storage,Problem} from './config/db';
import {startWorker} from './jobs/queue';
import {playerBundle} from './services/render';
const app=express();
const web=new Set([process.env.WEB_ORIGIN||'http://127.0.0.1:3000','http://localhost:3000']);
app.use((req,res,next)=>{
 const origin=req.get('origin');
 if(origin&&web.has(origin)){res.set('Access-Control-Allow-Origin',origin);res.vary('Origin');res.set('Access-Control-Allow-Methods','GET,POST,PUT,OPTIONS');res.set('Access-Control-Allow-Headers','Content-Type');}
 else if(origin&&!['GET','HEAD'].includes(req.method))return res.status(403).json({error:'Origin không hợp lệ'});
 if(req.method==='OPTIONS')return res.sendStatus(204);
 res.set('X-Content-Type-Options','nosniff');next();
});
app.use(express.json({limit:'12mb'}));
for(const folder of ['uploads','voice','music','templates'])app.use('/media/'+folder,express.static(path.join(storage,folder),{index:false,dotfiles:'deny',maxAge:'1h',setHeaders:r=>r.setHeader('Access-Control-Allow-Origin','*')}));
app.get('/studio/player.js',async(_,r)=>r.sendFile(await playerBundle()));
app.get('/studio/player',(_,r)=>r.type('html').send('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Remotion Preview</title><style>html,body,#root{width:100%;height:100%;margin:0;overflow:hidden}</style><body><div id="root"></div><script src="/studio/player.js"></script></body></html>'));
app.use('/api',api);
const errors:ErrorRequestHandler=(e,_req,res,_next)=>{const status=e instanceof Problem?e.status:e instanceof ZodError||e instanceof multer.MulterError?400:500;res.status(status).json({error:e instanceof ZodError?'Dữ liệu không hợp lệ: '+e.issues.map(x=>x.path.join('.')).join(', '):e.message||'Lỗi máy chủ'});};
app.use(errors);
const server=app.listen(port,process.env.BIND_HOST||'127.0.0.1',()=>{void startWorker().catch(e=>{console.error(e.message);server.close();process.exitCode=1;});console.log('Studio API http://127.0.0.1:'+port);});
