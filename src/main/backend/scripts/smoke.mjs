import {studioFetch as fetch} from './studio-fetch.mjs';
import assert from 'node:assert/strict';
import {deleteTestDraft} from './live-fixture.mjs';
const base=(process.env.PUBLIC_API||'http://127.0.0.1:4000')+'/api';
async function call(route,options){const response=await fetch(base+route,options);if(!response.ok)throw Error(route+' '+response.status+' '+await response.text());return response.json();}
const send=(route,body,method='POST')=>call(route,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function finished(id){const started=Date.now();let stage='';while(Date.now()-started<1800000){const d=await call('/drafts/'+id);if(d.stage!==stage){console.log(new Date().toISOString(),d.stage);stage=d.stage;}if(d.status==='done')return d;if(d.status==='failed')throw Error(d.id+' '+d.error);await new Promise(r=>setTimeout(r,3000));}throw Error('Timed out');}
let id=process.argv[2];
const owned=!id;
try{
if(!id){const form=new FormData();form.set('format','video');form.set('channel','TikTok');form.set('voice','vieneu-hai-dang');form.set('topic','Bản thử nghiệm: kể chuyện khoảng 25 giây về một góc đọc sách bên cửa sổ. Đồ họa điện ảnh bằng Remotion, typography có nhịp, nhạc piano và SFX vừa đủ.');form.set('text','Tư liệu minh họa để kiểm tra hệ thống: một góc đọc sách có bàn gỗ, sách và ánh sáng bên cửa sổ. Không có giá bán, địa chỉ, ưu đãi hoặc cam kết kinh doanh. Tự do kể chuyện cảm xúc; không thêm dữ kiện kinh doanh.');id=(await call('/drafts',{method:'POST',body:form})).id;console.log('Created',id);}
const d=await finished(id);assert.ok(d.output);assert.equal(d.state.visualreview.pass,true);assert.ok(d.output.timeline.tracks.visual.every(c=>c.tsx&&c.code));assert.ok(d.output.timeline.tracks.music.some(c=>c.sfx));assert.ok(d.output.timeline.tracks.music.some(c=>!c.sfx&&/\.mp3$/.test(c.media)));assert.ok(d.events.some(e=>e.agent==='n8n'));
const response=await fetch(base+'/drafts/'+id+'/export');assert.equal(response.status,200);const bytes=Buffer.from(await response.arrayBuffer());assert.ok(bytes.length>10000);
assert.equal((await fetch(base+'/internal/jobs/'+id+'/tasks/source.read',{method:'POST'})).status,401);
const invalid=await fetch(base+'/drafts/'+id+'/output',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedRevision:d.output.id-1,caption:d.output.caption,timeline:d.output.timeline})});assert.equal(invalid.status,409);
console.log('PASS real n8n + '+d.plan.engine+' + Remotion + visual review + MP4',id,bytes.length);
}finally{if(owned&&id)await deleteTestDraft(base,id);}
