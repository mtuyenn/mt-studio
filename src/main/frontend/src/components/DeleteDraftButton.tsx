'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Trash2,LoaderCircle} from 'lucide-react';
import {request,errorText} from '../lib/api';

export default function DeleteDraftButton({id,title,disabled=false,onDeleted}:{id:string;title:string;disabled?:boolean;onDeleted?:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState(''),[ready,setReady]=useState(false),[revision,setRevision]=useState<number|null>(null),[loading,setLoading]=useState(false);
 async function show(){setError('');setReady(false);setLoading(true);dialog.current?.showModal();try{const d=await request<{output?:{id:number}}>('/drafts/'+id);setRevision(d.output?.id??null);setReady(true);}catch(e){setError(errorText(e));}finally{setLoading(false);}}
 async function erase(){
  setBusy(true);setError('');
  try{await request('/drafts/'+id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedRevision:revision})});dialog.current?.close();if(onDeleted)onDeleted();else router.replace('/drafts');}
  catch(e){setError(errorText(e));setBusy(false);}
 }
 return <>
  <button type="button" className="subtle danger-button fit" disabled={disabled} onClick={show} aria-label={'Xóa bản nháp '+title}><Trash2 size={16}/><span>Xóa bản nháp</span></button>
  <dialog ref={dialog} className="delete-dialog" aria-labelledby={'delete-title-'+id} onCancel={e=>{if(busy)e.preventDefault();}}>
   <div className="delete-dialog-icon"><Trash2 size={23}/></div>
   <h2 id={'delete-title-'+id}>Xóa vĩnh viễn bản nháp?</h2>
   <p className="delete-draft-name">{title}</p>
   <p>MP4, tư liệu gốc, lời đọc, các bản dựng, ảnh kiểm tra và nhật ký riêng của bản nháp sẽ bị xóa. Tác vụ đang chạy sẽ được dừng.</p>
   <p>Tài nguyên còn được bản nháp khác sử dụng sẽ được giữ lại. Không thể hoàn tác thao tác này.</p>
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="delete-dialog-actions"><button type="button" className="subtle" disabled={busy} autoFocus onClick={()=>dialog.current?.close()}>Giữ bản nháp</button><button type="button" className="delete-confirm" disabled={busy||!ready} onClick={erase}>{busy?<><LoaderCircle size={16} className="spin"/>Đang dừng và xóa…</>:loading?'Đang kiểm tra…':<><Trash2 size={16}/>Xóa vĩnh viễn</>}</button></div>
  </dialog>
 </>;
}
