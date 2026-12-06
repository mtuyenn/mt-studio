'use client';
import {useEffect,useState} from 'react';
import type {Detail} from '../../../../shared/types';
import {request,send,errorText} from '../lib/api';
type Attempt={id:string;revision:number;status:string;error:string|null};
export default function ProjectHistory({draft,onRestore}:{draft:Detail;onRestore:(draft:Detail)=>void}){
 const [versions,setVersions]=useState<{revision:number;created:string}[]>([]),[attempts,setAttempts]=useState<Attempt[]>([]),[selected,select]=useState(''),[postId,setPostId]=useState(''),[checked,check]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const route='/drafts/'+draft.id,publishing=JSON.stringify(draft.publishing);
 useEffect(()=>{let live=true;Promise.all([request<typeof versions>(route+'/revisions'),request<Attempt[]>(route+'/publication')]).then(([v,a])=>{if(live){setVersions(v);setAttempts(a);}}).catch(e=>{if(live)setError(errorText(e));});return()=>{live=false;};},[route,draft.output?.id,publishing]);
 async function resolve(a:Attempt,outcome:'scheduled'|'not-created'){
  setBusy(true);setError('');try{await send(route+'/publication/'+a.id+'/resolve',{outcome,postId});setAttempts(await request<Attempt[]>(route+'/publication'));check(false);setPostId('');}catch(e){setError(errorText(e));}finally{setBusy(false);}
 }
 const uncertain=attempts.filter(a=>a.status==='uncertain'),frozen=!!draft.output?.finalized||!!draft.published||!!draft.publishing?.length||['queued','running'].includes(draft.status);
 return <section className="panel" aria-label="Lịch sử dự án và lịch đăng">
  {error&&<p role="alert" className="error">{error}</p>}
  {uncertain.map(a=><div key={a.id}><h3>Cần kiểm tra kết quả đăng</h3><p>{a.error} Bản sao phục vụ đăng vẫn được giữ.</p><label>Mã bài hoặc lịch đã tìm thấy trên Postiz<input value={postId} onChange={e=>setPostId(e.target.value)}/></label><button className="primary fit" disabled={busy||!postId.trim()} onClick={()=>void resolve(a,'scheduled')}>Xác nhận đã có lịch này</button><label><input type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/> Tôi đã kiểm tra Postiz và chắc chắn yêu cầu này chưa tạo lịch/bài.</label><button className="subtle" disabled={busy||!checked} onClick={()=>void resolve(a,'not-created')}>Xác nhận chưa tạo, cho phép gửi lại</button></div>)}
  {!uncertain.length&&attempts.some(a=>['preparing','sending','scheduled'].includes(a.status))&&<p role="status">Đang có yêu cầu đăng. Hãy hoàn tất hoặc đối soát lịch trước khi sửa và gửi tiếp.</p>}
  <details><summary>Lịch sử phiên bản dự án</summary><p>Khôi phục tạo một bản mới cần duyệt lại; phiên bản hiện tại được giữ trong lịch sử.</p>{versions.length?<><label>Phiên bản đã lưu<select value={selected} onChange={e=>select(e.target.value)}><option value="">Chọn phiên bản</option>{versions.map(v=><option key={v.revision} value={v.revision}>{v.revision} · {new Date(v.created).toLocaleString('vi-VN')}</option>)}</select></label><button className="primary fit" disabled={busy||frozen||!selected} onClick={async()=>{setBusy(true);setError('');try{onRestore(await send<Detail>(route+'/revisions/'+selected+'/restore',{expectedRevision:draft.output!.id}));select('');}catch(e){setError(errorText(e));}finally{setBusy(false);}}}>Khôi phục thành bản mới</button></>:<p>Chưa có phiên bản trước để khôi phục.</p>}</details>
 </section>;
}
