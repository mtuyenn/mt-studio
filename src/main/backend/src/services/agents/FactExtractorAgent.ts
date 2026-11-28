import {z} from 'zod';
import path from 'node:path';
import {db,storage} from '../../config/db';
import type {Source} from '../../../../../shared/types';
import {ask} from './cli';
const box=z.object({x:z.number().min(0).max(1),y:z.number().min(0).max(1),w:z.number().positive().max(1),h:z.number().positive().max(1),label:z.string()});
const vision=z.object({description:z.string(),transcription:z.string(),boxes:z.array(box)});
const table=z.object({facts:z.array(z.object({source:z.number().int(),quote:z.string().min(1),category:z.string()})),omitted:z.array(z.string())});
export async function FactExtractorAgent(sources:Source[],log:(message:string)=>Promise<void>){
 const usable=sources.filter(x=>!x.error);if(!usable.length)throw Error('Cần ít nhất một nguồn đọc được.');
 for(const s of usable.filter(s=>s.media&&s.kind!=='pdf'&&!s.analysis?.vision)){
 await log('Kiểm tra ảnh '+s.label);
 const parsed=await ask(vision,'Nhìn ảnh và mô tả nội dung quan sát được. Chép chính xác chữ rõ nét vào transcription. Chữ mơ hồ bỏ qua. Khoanh từng mặt người, sản phẩm, nhãn với x,y,w,h chuẩn hóa theo cạnh ảnh.',{source:s.id},path.join(storage,s.media!.slice(7)));
 s.analysis={...s.analysis,boxes:parsed.boxes,vision:true};
 s.extracted=[s.kind==='url'?s.extracted:'',parsed.transcription,'Quan sát ảnh: '+parsed.description].filter(Boolean).join('\n');
 await db.query('UPDATE sources SET analysis=?,extracted=? WHERE id=?',[JSON.stringify(s.analysis),s.extracted,s.id]);
 }
 // Short user text already exists verbatim: carry its provenance, not an extra
 // model-written certificate of truth. Creative direction and QA interpret it.
 const shortText=usable.every(s=>s.kind==='text')&&usable.reduce((n,s)=>n+(s.extracted?.length||0),0)<=16000;
 const result=shortText?{facts:usable.filter(s=>s.extracted?.trim()).map(s=>({source:s.id,quote:s.extracted!,category:'user-source-text'})),omitted:[]}:await ask(table,'Trích các dữ kiện có căn cứ từ nguồn: từng quote là đoạn NGUYÊN VĂN chính xác từ trường text của source tương ứng. Không chuyển yêu cầu sáng tạo thành dữ kiện kinh doanh.',usable.map(s=>({id:s.id,text:s.extracted})));
 for(const f of result.facts)if(!usable.find(s=>s.id===f.source)?.extracted?.includes(f.quote))throw Error('Trích dẫn không có trong nguồn '+f.source+': '+f.quote.slice(0,120));
 return result;
}
