'use client';
import {useEffect,useState} from 'react';
import type {Detail} from '../../../../shared/types';
import {request,send,errorText} from '../lib/api';
export default function ProjectHistory({draft,onRestore}:{draft:Detail;onRestore:(draft:Detail)=>void}){
 const [versions,setVersions]=useState<{revision:number;created:string}[]>([]),[selected,select]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const route='/drafts/'+draft.id;
 useEffect(()=>{let live=true;request<typeof versions>(route+'/revisions').then(v=>{if(live)setVersions(v);}).catch(e=>{if(live)setError(errorText(e));});return()=>{live=false;};},[route,draft.output?.id]);
 const frozen=!!draft.output?.finalized||!!draft.published||!!draft.publishing?.length||['queued','running'].includes(draft.status);
 return <section className="panel" aria-label="Lịch sử dự án">
  {error&&<p role="alert" className="error">{error}</p>}
  <details><summary>Lịch sử phiên bản dự án</summary><p>Khôi phục tạo một bản mới cần duyệt lại; phiên bản hiện tại được giữ trong lịch sử.</p>{versions.length?<><label>Phiên bản đã lưu<select value={selected} onChange={e=>select(e.target.value)}><option value="">Chọn phiên bản</option>{versions.map(v=><option key={v.revision} value={v.revision}>{v.revision} · {new Date(v.created).toLocaleString('vi-VN')}</option>)}</select></label><button className="primary fit" disabled={busy||frozen||!selected} onClick={async()=>{setBusy(true);setError('');try{onRestore(await send<Detail>(route+'/revisions/'+selected+'/restore',{expectedRevision:draft.output!.id}));select('');}catch(e){setError(errorText(e));}finally{setBusy(false);}}}>Khôi phục thành bản mới</button></>:<p>Chưa có phiên bản trước để khôi phục.</p>}</details>
 </section>;
}
