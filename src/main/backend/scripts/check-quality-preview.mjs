import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:3000/api';
const form=new FormData();form.set('format','video');form.set('channel','TikTok');form.set('voice','vi-VN-HoaiMyNeural');
form.set('topic','Phác thảo 8 giây về đọc sách. Một cảnh, hai nhịp chữ lớn: MỞ MỘT TRANG / CHẬM MỘT NHỊP. Typography biên tập sáng, tương phản rõ.');
form.set('text','Đây là bản thử hình ảnh, không phải quảng cáo doanh nghiệp. Chủ đề: một khoảnh khắc đọc sách để chậm lại. Làm đúng một cảnh khoảng 8 giây với hai nhịp thị giác phát triển rõ. Hướng thử: giấy ngà sáng, mực đen và điểm nhấn đỏ gạch, typography lớn có phân cấp; minh họa quyển sách giàu hình khối gắn với chữ, chuyển động theo từng nhịp. Thông điệp trên hình: MỞ MỘT TRANG, sau đó CHẬM MỘT NHỊP. Lời đọc ngắn: Mở một trang sách. Để những vội vàng ở lại phía sau. Không thêm dải phụ đề bé, thẻ CTA hay những hạt bụi để lấp cảnh trống. Đây là chỉ đạo riêng cho bản thử, không phải mẫu bắt buộc của hệ thống.');
const created=await fetch(base+'/drafts',{method:'POST',body:form});assert.equal(created.status,202,await created.clone().text());const {id}=await created.json();await writeFile('../../../target/quality-preview-id.txt',id);const started=Date.now();let last='',d;
console.log('Preview',id);
while(Date.now()-started<1200000){const response=await fetch(base+'/drafts/'+id);d=await response.json();if(d.stage!==last){console.log(Math.round((Date.now()-started)/1000)+'s',d.stage);last=d.stage;}if(d.status==='done')break;if(d.status==='failed')throw Error(d.error);await new Promise(r=>setTimeout(r,3000));}
assert.equal(d.status,'done');assert.equal(d.state.visualreview.version,'mobile-art-v2');assert.equal(d.state.visualreview.pass,true);assert.ok(d.state.visualreview.scores.every(s=>Math.min(s.readability,s.composition,s.motion,s.coherence)>=7));
const file=await fetch(base+'/drafts/'+id+'/export');assert.equal(file.status,200);await writeFile('../../../target/quality-preview.mp4',Buffer.from(await file.arrayBuffer()));console.log('PASS preview',Math.round((Date.now()-started)/1000)+' seconds',JSON.stringify(d.state.visualreview));
