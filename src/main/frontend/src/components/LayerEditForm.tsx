'use client';
import {useState} from 'react';
import {Sparkles} from 'lucide-react';
import {errorText} from '../lib/api';

const examples={
 visual:'Ví dụ: Làm tiêu đề trong clip lớn hơn và chuyển xuống một chút.',
 voice:'Ví dụ: Đọc đoạn này nhanh hơn 10%, giữ nguyên lời.',
 text:'Ví dụ: Rút gọn tiêu đề còn một dòng và đổi chữ sang màu vàng.',
};
export default function LayerEditForm({track,busy,apply}:{track:keyof typeof examples;busy:boolean;apply:(instruction:string)=>Promise<void>}){
 const [instruction,write]=useState(''),[working,work]=useState(false),[error,fail]=useState(''),[done,finish]=useState(false);
 return <form className="layer-edit-form" onSubmit={async e=>{
  e.preventDefault();
  if(busy||working||!instruction.trim())return;
  work(true);fail('');finish(false);
  try{await apply(instruction.trim());write('');finish(true);}catch(e){fail(errorText(e));}finally{work(false);}
 }}>
  <label htmlFor="layer-instruction">Muốn thay đổi gì ở lớp này?</label>
  <textarea id="layer-instruction" rows={3} maxLength={2500} placeholder={examples[track]} value={instruction} disabled={busy||working}
   onChange={e=>{write(e.target.value);finish(false);fail('');}}/>
  <button type="submit" className="primary fit" disabled={busy||working||!instruction.trim()}><Sparkles size={15}/>{working?'Đang sửa lớp…':'Sửa riêng lớp này'}</button>
  {error&&<small className="error" role="alert">{error}</small>}
  {done&&<small role="status">Đã nhận yêu cầu. Tiến độ xử lý hiển thị trong dự án; kết quả được giữ khi tải lại trang.</small>}
 </form>;
}
