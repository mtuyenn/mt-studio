import {z} from 'zod';
import path from 'node:path';
import {db,rows,storage} from '../../config/db';
import type {Source} from '../../../../../shared/types';
import {ask,model} from './cli';
import {agentSkill} from './agentSkills';
import {manualFacts} from './manualSource';
import {fileIdentity,fingerprint,mediaFile} from '../artifacts';
import {run} from '../ingest';
const box=z.object({x:z.number().min(0).max(1),y:z.number().min(0).max(1),w:z.number().positive().max(1),h:z.number().positive().max(1),label:z.string()});
const vision=z.object({description:z.string(),transcription:z.string(),boxes:z.array(box)});
const table=z.object({facts:z.array(z.object({source:z.number().int(),quote:z.string().min(1),category:z.string()})),omitted:z.array(z.string())});
const pdfReading=z.object({pages:z.array(z.object({number:z.number().int().positive(),readable:z.boolean(),text:z.string(),problem:z.string()})),facts:z.array(z.object({page:z.number().int().positive(),quote:z.string().min(1),category:z.string()}))});
export function requireSources(sources:Source[]){
 const failed=sources.filter(s=>s.kind!=='text'&&(s.error||!s.extracted?.trim()));
 if(failed.length)throw Error('Dừng tại nguồn bắt buộc: '+failed.map(s=>s.label+' · '+(s.error||'chưa đọc được')).join(' | '));
}
async function readPDF(s:Source,log:(message:string)=>Promise<void>){
 if(!s.media)throw Error('PDF thiếu tệp gốc: '+s.label);
 const file=await mediaFile(s.media),hash=await fileIdentity(file);
 const inputHash=fingerprint({hash,reader:'antigravity-pdf-v1',skill:await agentSkill('source'),model});
 try{
  const rendered=JSON.parse((await run(process.env.PYTHON||'python',['scripts/render-pdf.py',file,path.join(storage,'uploads'),'pdf-'+hash.slice(0,24)],{windowsHide:true,timeout:120000,maxBuffer:2_000_000})).stdout);
  const valid=(source:Source)=>source.analysis?.reader==='antigravity-pdf-v1'&&source.analysis.inputHash===inputHash&&source.extracted?.trim()&&!source.error&&source.analysis.pages?.length===rendered.pages.length;
  const cached=valid(s)?s:(await rows<Source>("SELECT * FROM sources WHERE id<>? AND kind='pdf' AND error IS NULL AND analysis->>'$.inputHash'=? AND analysis->>'$.reader'='antigravity-pdf-v1' AND extracted IS NOT NULL AND extracted<>'' LIMIT 1",[s.id,inputHash])).find(valid);
  if(cached){
   const analysis={...cached.analysis,pages:rendered.pages.map((p:any)=>({...p,text:cached.analysis!.pages!.find(page=>page.number===p.number)?.text})),facts:cached.analysis?.facts?.map(f=>({...f,source:s.id}))};
   if(await fileIdentity(file)!==hash)throw Error('PDF gốc đã thay đổi trong khi phục hồi bản đọc');
   await db.query('UPDATE sources SET extracted=?,analysis=?,error=NULL WHERE id=?',[cached.extracted,JSON.stringify(analysis),s.id]);
   await log('Dùng lại bản đọc PDF: bytes gốc, model và hướng dẫn nguồn còn khớp'+(cached.id!==s.id?' · Tái sử dụng từ tài liệu đã đọc ở bản nháp khác':''));
   return {...s,extracted:cached.extracted,analysis,error:null};
  }
  await log('Agent nguồn đang đọc trực tiếp PDF: '+s.label);
  const parsed=await ask(pdfReading,await agentSkill('source')+'\nRead the ORIGINAL PDF directly using read_file, including every visual page of scanned PDFs. Return one pages entry per physical page in order. Transcribe its readable text faithfully, preserving table rows, headings, units, conditions, dates and notes. Do not replace transcription with a summary. readable=false and problem must explain any page that cannot be read. A signature-only page may have short text. facts must quote continuous verbatim passages from that same page; extract the material relevant to the request, including limitations. The request is creative intent, never proof of a claim.',{source:s.id,expectedPages:rendered.pages.length},undefined,[file]);
  if(await fileIdentity(file)!==hash)throw Error('PDF gốc đã thay đổi trong khi agent đọc; chưa lưu kết quả lỗi thời.');
  if(parsed.pages.length!==rendered.pages.length||parsed.pages.some((p,i)=>p.number!==i+1||!p.readable)||!parsed.pages.some(p=>p.text.trim()))throw Error('Agent chưa đọc đầy đủ các trang PDF: '+parsed.pages.filter(p=>!p.readable).map(p=>p.number+': '+p.problem).join(' · '));
  for(const fact of parsed.facts)if(!parsed.pages.find(p=>p.number===fact.page)?.text.includes(fact.quote))throw Error('Trích dẫn PDF không khớp trang '+fact.page);
  const extracted=parsed.pages.map(p=>'Trang '+p.number+'\n'+p.text).join('\n\n');
  const analysis={...s.analysis,reader:'antigravity-pdf-v1',inputHash,vision:true,pages:rendered.pages.map((p:any)=>({...p,text:parsed.pages[p.number-1].text})),facts:parsed.facts.map(f=>({source:s.id,quote:f.quote,category:f.category,page:f.page}))};
  await db.query('UPDATE sources SET extracted=?,analysis=?,error=NULL WHERE id=?',[extracted,JSON.stringify(analysis),s.id]);return {...s,extracted,analysis,error:null};
 }catch(e){const error=(e as Error).message;await db.query('UPDATE sources SET error=? WHERE id=?',[error.slice(0,700),s.id]);throw Error('Không đọc được nguồn bắt buộc '+s.label+': '+error);}
}
export async function FactExtractorAgent(sources:Source[],log:(message:string)=>Promise<void>,context?:{topic?:string|null;request?:(string|null|undefined)[]}){
 const pdfIndexes=sources.flatMap((s,i)=>s.kind==='pdf'?[i]:[]);
 for(const i of pdfIndexes)sources[i]=await readPDF(sources[i],log);
 const failed=sources.filter(s=>s.error);if(failed.length)throw Error('Dừng tại nguồn bắt buộc: '+failed.map(s=>s.label+' · '+s.error).join(' | '));
 const usable=sources.filter(x=>!x.error);if(!usable.length)throw Error('Cần ít nhất một nguồn đọc được.');
 // Run vision transcription/boxing on explicit image sources and image-led URLs whose text body is minimal, skipping generic article og:image banners.
 const imageTargets=usable.filter(s=>s.media&&(s.kind==='image'||(s.kind==='url'&&(s.extracted||'').trim().length<240))&&!s.analysis?.vision);
 await Promise.all(imageTargets.map(async s=>{
  await log('Kiểm tra ảnh '+s.label);
  const parsed=await ask(vision,await agentSkill('source')+'\nNhìn ảnh và mô tả nội dung quan sát được. Chép chính xác chữ rõ nét vào transcription. Chữ mơ hồ bỏ qua. Khoanh từng mặt người, sản phẩm, nhãn với x,y,w,h chuẩn hóa theo cạnh ảnh.',{source:s.id},path.join(storage,s.media!.slice(7)));
  s.analysis={...s.analysis,boxes:parsed.boxes,vision:true};
  s.extracted=[parsed.transcription,'Quan sát ảnh: '+parsed.description].filter(Boolean).join('\n');
  await db.query('UPDATE sources SET analysis=?,extracted=? WHERE id=?',[JSON.stringify(s.analysis),s.extracted,s.id]);
 }));
 requireSources(sources);
 // Text can contain both real subject data and a creative request, even beside
 // a PDF. Keep its assertions without promoting a requested headline to proof.
 const external=usable.filter(s=>s.kind!=='text');
 const pdfOnly=external.length&&external.every(s=>s.kind==='pdf');
 const [manual,extractedResult]=await Promise.all([
  Promise.all(usable.filter(s=>s.kind==='text').map(manualFacts)).then(list=>list.flat()),
  !external.length||pdfOnly?Promise.resolve(null):ask(table,
   await agentSkill('source')+'\nTrích dữ kiện có căn cứ: quote là đoạn NGUYÊN VĂN liên tục trong text. Những nguồn này là tư liệu bên ngoài, không phải chỉ đạo sáng tạo. Ưu tiên trích các quy định, con số, thời hạn, phạm vi hiệu lực, điều kiện và ngoại lệ phục vụ trực tiếp chủ đề/yêu cầu (nếu có); gộp câu/đoạn liên quan thay vì chép lặp lại toàn bộ phụ lục hoặc phần không liên quan, và ghi phần lược bỏ vào omitted.',
   {...(context?.topic?{topic:context.topic}:{}),...(context?.request?.filter(Boolean).length?{request:context.request.filter(Boolean)}:{}),sources:external.map(s=>({id:s.id,text:s.extracted}))},undefined,undefined,{effort:'medium'})
 ]);
 const result=!external.length?{facts:manual,omitted:[]}:pdfOnly?{facts:[...external.flatMap(s=>s.analysis?.facts||[]),...manual],omitted:[]}:extractedResult!;
 if(external.length&&!pdfOnly)result.facts.push(...manual.map(f=>({category:'user-provided',...f})));
 for(const f of result.facts)if(!usable.find(s=>s.id===f.source)?.extracted?.includes(f.quote))throw Error('Trích dẫn không có trong nguồn '+f.source+': '+f.quote.slice(0,120));
 return result;
}
