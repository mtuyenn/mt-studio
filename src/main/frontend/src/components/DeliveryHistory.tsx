'use client';
import {useCallback,useEffect,useState} from 'react';
import {Clock3,Download,RefreshCw,Play,CheckCircle2} from 'lucide-react';
import {request,errorText} from '../lib/api';
import type {TelegramHistory} from '../../../../shared/telegram';

const labels:Record<string,string>={delivered:'Studio đã giao MP4',delivery_confirmed:'Đã xác nhận nhận video',approved:'Khách duyệt video',revision_requested:'Khách yêu cầu sửa',support_requested:'Khách cần hỗ trợ',support_replied:'Studio trả lời'};
const time=(v:string)=>new Date(v).toLocaleString('vi-VN');
export default function DeliveryHistory({orderId,refreshKey}:{orderId:string;refreshKey:string}){
 const [history,setHistory]=useState<TelegramHistory|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[view,setView]=useState<number|null>(null);
 const load=useCallback(async()=>{setBusy(true);try{setHistory(await request<TelegramHistory>('/telegram/orders/'+orderId+'/history'));setError('');}catch(e){setError(errorText(e));}finally{setBusy(false);}},[orderId]);
 useEffect(()=>{let live=true;request<TelegramHistory>('/telegram/orders/'+orderId+'/history').then(v=>{if(live){setHistory(v);setError('');}}).catch(e=>{if(live)setError(errorText(e));});return()=>{live=false;};},[orderId,refreshKey]);
 const base='/api/telegram/orders/'+orderId;
 const versionLabel=(revision:number|null)=>{const index=history?.videos.findIndex(v=>v.revision===revision)??-1;return index<0?'':' · Bản '+(history!.videos.length-index);};
 return <section className="delivery-history" aria-label="Lịch sử MP4 và phản hồi"><div className="row-between"><h3><Clock3 size={16}/>Lịch sử MP4 & phản hồi</h3><button className="subtle" disabled={busy} onClick={()=>void load()} aria-label="Làm mới lịch sử"><RefreshCw size={14}/></button></div>
  {error&&<p className="error" role="alert">{error}</p>}
  {!history?<p className="telegram-muted">Đang tải lịch sử…</p>:<>
   {!history.videos.length?<p className="telegram-muted">Chưa có MP4 được lưu trong lịch sử giao của đơn này.</p>:history.videos.map((v,index)=>{
    const edit=history.edits.find(e=>e.result_revision===v.revision);
    return <article className="delivery-version" key={v.revision}><div className="row-between"><b>Bản {history.videos.length-index}</b>{v.approved&&<span className="telegram-state allowed"><CheckCircle2 size={12}/>Khách đã duyệt</span>}</div>
     <p className="telegram-muted">{v.delivered_at?'Đã giao '+time(v.delivered_at):'Đã lưu file · chưa xác nhận giao thành công'} · {v.width}×{v.height} · {v.seconds.toFixed(1)} giây</p>
     {edit&&<p className="delivery-note"><b>Sửa theo yêu cầu:</b> {edit.instruction}</p>}
     <div className="delivery-links"><button className="subtle" onClick={()=>setView(view===v.revision?null:v.revision)}><Play size={13}/>{view===v.revision?'Đóng video':'Xem bản này'}</button><a className="subtle" href={base+'/deliveries/'+v.revision+'/video?download=1'}><Download size={13}/>MP4 gốc</a>{v.caption!==null&&<a className="subtle" href={base+'/bundle?revision='+v.revision}><Download size={13}/>MP4 + caption (.ZIP)</a>}</div>
     {view===v.revision&&<video controls preload="metadata" src={base+'/deliveries/'+v.revision+'/video'}/>}
     {v.caption!==null?<details><summary>Caption của bản này</summary><p className="delivery-caption">{v.caption||'Không có nội dung caption.'}</p></details>:<p className="telegram-muted">Bản cũ chưa lưu caption riêng.</p>}
    </article>;
   })}
   <h4>Phản hồi theo thời gian</h4>{!history.feedback.length?<p className="telegram-muted">Chưa có phản hồi được ghi nhận.</p>:<ol className="delivery-events">{history.feedback.map(f=><li key={f.id}><div><b>{labels[f.kind]||f.kind}{versionLabel(f.revision)}</b><time>{time(f.created)}</time></div>{f.body&&<p>{f.body}</p>}</li>)}</ol>}
   {history.edits.filter(e=>e.status==='failed').map(e=><p className="error" key={e.id}>Yêu cầu sửa cần kiểm tra: {e.instruction}{e.error?' · '+e.error:''}</p>)}
  </>}
 </section>;
}
