import {request as http} from 'node:http';
import {request as https} from 'node:https';
import {lookup} from 'node:dns/promises';
import {writeFile,rm} from 'node:fs/promises';
import ipaddr from 'ipaddr.js';
import * as cheerio from 'cheerio';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {checkFFmpeg,ffprobe} from '../config/media';
import {db,storage} from '../config/db';
import type {Source} from '../../../../shared/types';
export const run=promisify(execFile);
type Resource={body:Buffer;url:string;mime:string};
async function download(raw:string,type:'page'|'image',depth=0):Promise<Resource>{
 const url=new URL(raw);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||depth>4||url.port&&!['80','443'].includes(url.port))throw Error('Cần URL HTTP(S) công khai');
 const addresses=await lookup(url.hostname.replace(/^\[|\]$/g,''),{all:true});
 if(!addresses.length||addresses.some(a=>ipaddr.process(a.address).range()!=='unicast'))throw Error('Địa chỉ phải thuộc Internet công khai');
 const {address,family}=addresses[0];
 const accept=type==='page'?['text/html','text/plain','application/xhtml+xml']:['image/jpeg','image/webp','image/png'];
 const maxBytes=type==='page'?3_000_000:12_000_000;
 const result=await new Promise<Resource|string>((resolve,reject)=>{
 const req=(url.protocol==='https:'?https:http)(url,{signal:AbortSignal.timeout(16000),headers:{'User-Agent':'MocStudio/1.0',Accept:accept.join(',')},family,lookup:(_host,opts,cb)=>opts.all?cb(null,[{address,family}] as never):cb(null,address,family)},res=>{
 if(res.statusCode&&res.statusCode>=300&&res.statusCode<400&&res.headers.location){res.resume();return resolve(new URL(res.headers.location,url).href);}
 const mime=res.headers['content-type']?.split(';')[0].toLowerCase()||'';
 if(res.statusCode!==200||!accept.includes(mime)){res.resume();return reject(Error('Website trả nội dung không phù hợp · HTTP '+res.statusCode));}
 const chunks:Buffer[]=[];let size=0;res.on('error',reject);res.on('data',(b:Buffer)=>{size+=b.length;if(size>maxBytes)req.destroy(Error('Tư liệu trên web quá lớn'));else chunks.push(b);});
 res.on('end',()=>resolve({body:Buffer.concat(chunks),url:url.href,mime}));
 });req.on('error',reject);req.end();
 });
 return typeof result==='string'?download(result,type,depth+1):result;
}
export function extractWebpage(html:string){
 const $=cheerio.load(html);$('style,script,noscript,svg,nav,footer,aside,[role="complementary"]').remove();
 const main=$('[itemprop="articleBody"]').first().length?$('[itemprop="articleBody"]').first():$('article').first().length?$('article').first():$('main').first().length?$('main').first():$('body');
 const featured=$('meta[property="og:image"]').attr('content')||main.find('img').first().attr('src');
 main.find('p,h1,h2,h3,li,br,tr').append('\n');
 const text=[$('title').text(),main.text()].map(s=>s.replace(/[\t ]+/g,' ').trim()).filter(Boolean).join('\n');
 return {text,featured:featured||null};
}
async function webpage(raw:string){
 const page=await download(raw,'page');
 const result=extractWebpage(page.body.toString('utf8'));
 return {...result,featured:result.featured?new URL(result.featured,page.url).href:null};
}
async function inspect(kind:'image'|'pdf',file:string){
 const output=await run(process.env.PYTHON||'python',['scripts/extract.py',kind,file],{encoding:'utf8',timeout:45000,maxBuffer:5_000_000,windowsHide:true});
 return JSON.parse(output.stdout);
}
export async function inspectImage(media:string){
 const file=path.join(storage,media.slice(7));await checkFFmpeg();const probe=await run(ffprobe,['-v','error','-show_entries','stream=codec_name,width,height','-of','json',file],{windowsHide:true});const frame=JSON.parse(probe.stdout).streams?.[0];if(!frame||!['png','mjpeg','webp'].includes(frame.codec_name)||!frame.width||frame.width*frame.height>45000000)throw Error('Ảnh không hợp lệ hoặc quá lớn');const result={width:frame.width,height:frame.height,boxes:[]};
 try{const ocr=await run('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/ocr.ps1',file],{encoding:'utf8',timeout:20000,windowsHide:true});
 const labels=JSON.parse(ocr.stdout);return {text:String(labels.text||''),analysis:{...result,boxes:[...result.boxes,...labels.boxes]}};
 }catch{return {text:'',analysis:result};}
}
export async function ingest(s:Source):Promise<Source>{
 let extracted=s.extracted||'',media=s.media,analysis=s.analysis,error:string|null=null;
 try{
 if(s.kind==='url'){
 const page=await webpage(s.label);extracted=page.text;
 if(page.featured&&!media){
 let filename:string|undefined;
 try{const photo=await download(page.featured,'image');const extension=photo.mime==='image/jpeg'?'jpg':photo.mime.split('/')[1];
 const asset='/media/uploads/'+crypto.randomUUID()+'.'+extension;filename=path.join(storage,asset.slice(7));await writeFile(filename,photo.body);
 const img=await inspectImage(asset);media=asset;analysis=img.analysis;extracted+=[img.text].filter(Boolean).map(x=>'\n'+x).join('');
 }catch{if(filename)await rm(filename,{force:true});}
 }
 }else if(media&&s.kind==='image'){const result=await inspectImage(media);extracted=result.text;analysis=result.analysis;}
 // PDFs are read by the source agent from the ORIGINAL file, including scans.
 else if(media&&s.kind==='pdf')return {...s,error:null};
 if(s.kind!=='image'&&!extracted.trim())throw Error('Không tìm thấy nội dung có thể đọc');
 if(extracted.length>60000)throw Error('Nguồn dài quá 60.000 ký tự. Hãy chia nhỏ tư liệu.');
 }catch(e){error=e instanceof Error?e.message.slice(0,700):'Không đọc được nguồn';}
 await db.query('UPDATE sources SET media=?,extracted=?,analysis=?,error=? WHERE id=?',[media,extracted,analysis?JSON.stringify(analysis):null,error,s.id]);
 return {...s,media,extracted,analysis,error};
}
