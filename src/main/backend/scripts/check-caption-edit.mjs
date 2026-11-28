import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const id=(await readFile('../../../target/remotion-smoke-id.txt','utf8')).trim();const api='http://127.0.0.1:4000/api';
async function detail(){return (await fetch(api+'/drafts/'+id)).json();}
const before=await detail();assert.equal(before.status,'done');
const caption='Một nhịp chậm cho ngày mới.';
const response=await fetch(api+'/drafts/'+id+'/chat-edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({instruction:'Chỉ sửa caption bài đăng thành đúng câu: "'+caption+'". Giữ nguyên toàn bộ video, hình, nhạc và giọng đọc. Không thêm chữ này lên hình.',expectedRevision:before.output.id,caption:before.output.caption,timeline:before.output.timeline})});assert.equal(response.status,202,await response.text());
const started=Date.now();let next,last='';while(Date.now()-started<900000){next=await detail();if(next.stage!==last){console.log(next.stage);last=next.stage;}if(next.status==='failed')throw Error(next.error);if(next.status==='done'&&next.output.id!==before.output.id)break;await new Promise(r=>setTimeout(r,3000));}
assert.notEqual(next.output.id,before.output.id);assert.equal(next.output.caption,caption);assert.deepEqual(next.output.timeline,before.output.timeline);assert.equal(next.state.visualreview.reused,true);assert.match(next.state.run,/^[a-f\d-]{36}$/i);
console.log('PASS real n8n execution identity + caption-only edit preserves video and reuses visual review');
