'use client';
import './production.css';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Activity,ArrowUpRight,ChevronLeft,ChevronRight,Clock3,Clapperboard,Pause,Play,RefreshCw,Search,Workflow} from 'lucide-react';
import {request,send,errorText} from '../../lib/api';
import {productionLabels,type ProductionBoard,type ProductionItem,type ProductionState} from '../../../../../shared/production';

const filters:['all'|ProductionState,string][]=[['all','Tất cả'],['working','Đang xử lý'],['rendering','Đang render'],['render-waiting','Chờ render'],['queued','Chờ xử lý'],['attention','Cần xử lý'],['paused','Đã dừng'],['ready','Sẵn sàng xem'],['completed','Đã chốt MP4']];
function elapsed(start:number,now:number){const seconds=Math.max(0,Math.floor((now-start)/1000));return seconds<60?seconds+' giây':Math.floor(seconds/60)+' phút '+seconds%60+' giây';}
function title(item:ProductionItem){return item.orderNumber?'MT-'+String(item.orderNumber).padStart(5,'0'):item.id.slice(0,8).toUpperCase();}
export default function Production(){
 const [q,setQ]=useState(''),[state,setState]=useState<'all'|ProductionState>('all'),[page,setPage]=useState(1),[refresh,setRefresh]=useState(0);
 const [loaded,setLoaded]=useState<{key:string;value:ProductionBoard}|null>(null),[loadError,setLoadError]=useState(''),[actionError,setActionError]=useState(''),[notice,setNotice]=useState(''),[acting,setActing]=useState('');
 const key='/production?'+new URLSearchParams({q,state,page:String(page)}),board=loaded?.key===key?loaded.value:null;
 useEffect(()=>{
  let live=true,inflight=false;const controller=new AbortController();
  const load=async()=>{if(inflight)return;inflight=true;try{const value=await request<ProductionBoard>(key,{signal:controller.signal});if(live){setLoaded({key,value});setLoadError('');}}catch(e){if(live)setLoadError(errorText(e));}finally{inflight=false;}};
  const first=setTimeout(()=>void load(),180),timer=setInterval(()=>void load(),3000);
  return()=>{live=false;controller.abort();clearTimeout(first);clearInterval(timer);};
 },[key,refresh]);
 async function action(item:ProductionItem,kind:'stop'|'retry'){
  if(kind==='stop'&&!window.confirm('Dừng '+title(item)+'? Kết quả và checkpoint đã có được giữ để tiếp tục sau.'))return;
  setActing(item.id);setActionError('');setNotice('');
  try{await send('/drafts/'+item.id+'/'+kind,{});setNotice(kind==='stop'?'Đã yêu cầu dừng '+title(item)+'.':'Đã xếp '+title(item)+' vào hàng đợi tiếp tục.');setRefresh(v=>v+1);}catch(e){setActionError(errorText(e));}finally{setActing('');}
 }
 const count=(s:'all'|ProductionState)=>!board?'—':s==='all'?Object.values(board.counts).reduce((a,b)=>a+b,0):board.counts[s];
 return <div className="production-board"><header className="heading production-board-heading"><div><div className="eyebrow"><i/>MT STUDIO · SẢN XUẤT</div><h1>Điều phối sản xuất</h1><p>Theo dõi video mới và các lượt sửa trong cùng một bảng.</p></div><button className="subtle" onClick={()=>setRefresh(v=>v+1)}><RefreshCw size={15}/>Làm mới</button></header>
  <section className="production-capacity" aria-label="Tài nguyên sản xuất"><div className="production-capacity-render"><span className="production-capacity-icon"><Clapperboard size={22}/></span><div><b>Render {!board?'—':board.render.active?'1':'0'} / 1 video</b><p>{!board?'Đang kiểm tra hàng render…':board.render.active?'Một video đang dựng trên máy.':'Sẵn sàng nhận lượt render tiếp theo.'}</p></div><span className="production-capacity-wait"><Clock3 size={14}/>{board?.render.waiting.length??'—'} chờ</span></div><div className="production-capacity-ai"><Workflow size={18}/><div><b>AI chạy song song</b><p>Chờ render không chặn xử lý nội dung của đơn khác.</p></div></div></section>
  {loadError&&<p className="error" role="alert">Không cập nhật được bảng: {loadError} <button className="subtle" onClick={()=>setRefresh(v=>v+1)}>Thử lại</button></p>}
  {actionError&&<p className="error" role="alert">{actionError}</p>}{notice&&<p className="feedback" role="status">{notice}</p>}
  <div className="production-tools"><label className="search-field"><Search size={16}/><input aria-label="Tìm video sản xuất" placeholder="Mã đơn, tên khách hoặc nội dung video…" value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></label><small>{board?'Cập nhật '+new Date(board.updatedAt).toLocaleTimeString('vi-VN'):'Đang tải…'} · tự cập nhật 3 giây</small></div>
  <div className="production-filter-bar" role="group" aria-label="Lọc sản xuất">{filters.map(([value,label])=><button key={value} aria-pressed={state===value} onClick={()=>{setState(value);setPage(1);}}>{label}<span>{count(value)}</span></button>)}</div>
  <section className="production-table-panel" aria-label="Danh sách sản xuất" aria-busy={!board}>
   {!board?<div className="production-board-empty"><Activity size={25}/><p>{loadError?'Chưa tải được dữ liệu. Bấm Thử lại để kết nối.':'Đang tải tình trạng sản xuất…'}</p></div>:!board.items.length?<div className="production-board-empty"><Clapperboard size={28}/><h2>Chưa có video phù hợp</h2><p>{q||state!=='all'?'Đổi bộ lọc để xem các video khác.':'Video sẽ xuất hiện sau khi tạo bản nháp hoặc duyệt đơn Telegram.'}</p>{(q||state!=='all')&&<button className="subtle" onClick={()=>{setQ('');setState('all');setPage(1);}}>Xóa bộ lọc</button>}</div>:<table className="production-table"><thead><tr><th>Video / khách hàng</th><th>Trạng thái</th><th>Công đoạn hiện tại</th><th>Tiến độ</th><th>Thao tác</th></tr></thead><tbody>{board.items.map(item=><tr key={item.id} data-state={item.state}>
    <td className="production-video"><span>{title(item)} · {item.channel}</span><Link href={'/drafts/'+item.id}>{item.title}</Link><small>{item.customer||'Tạo tại Studio'}{item.editing?' · Đang xử lý yêu cầu sửa':''}</small><time>{new Date(item.created).toLocaleString('vi-VN')}</time></td>
    <td data-col="Trạng thái"><span className={'production-status '+item.state}>{productionLabels[item.state]}</span>{item.render&&<small>{item.render.quality==='final'?'Xuất MP4':'Dựng bản kiểm tra'}</small>}</td>
    <td data-col="Công đoạn" className="production-phase"><p>{item.stage}</p>{item.renderPosition!==null&&<small>Vị trí #{item.renderPosition} · đã chờ {elapsed(item.render!.enqueuedAt,board.updatedAt)}</small>}{item.state==='rendering'&&item.render?.startedAt&&<small>Đã chạy {elapsed(item.render.startedAt,board.updatedAt)}</small>}{item.error&&<p className="production-row-error">{item.error}</p>}</td>
    <td data-col="Tiến độ" className="production-progress"><span>{item.progress}%</span><progress max={100} value={item.progress} aria-label={'Tiến độ '+title(item)}/></td>
    <td className="production-actions"><Link className="subtle" href={'/drafts/'+item.id}>Mở<ArrowUpRight size={13}/></Link>{item.canStop&&<button className="subtle" disabled={!!acting} onClick={()=>void action(item,'stop')} aria-label={'Dừng '+title(item)}><Pause size={12}/>{acting===item.id?'Đang xử lý…':'Dừng'}</button>}{item.canRetry&&<button className="subtle" disabled={!!acting} onClick={()=>void action(item,'retry')} aria-label={'Tiếp tục '+title(item)}><Play size={12}/>{acting===item.id?'Đang xử lý…':'Tiếp tục'}</button>}</td>
   </tr>)}</tbody></table>}
  </section>
  {board&&<div className="management-pagination"><span>{board.total} video · Trang {board.page}/{Math.max(1,Math.ceil(board.total/board.pageSize))}</span><button className="subtle" disabled={board.page===1} onClick={()=>setPage(board.page-1)}><ChevronLeft size={14}/>Trước</button><button className="subtle" disabled={board.page*board.pageSize>=board.total} onClick={()=>setPage(board.page+1)}>Sau<ChevronRight size={14}/></button></div>}
 </div>;
}
