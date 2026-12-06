'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {FileText,Clapperboard,ArrowUpRight,Plus} from 'lucide-react';
import type {Draft} from '../../../../../shared/types';
import {request,errorText} from '../../lib/api';
import DeleteDraftButton from '../../components/DeleteDraftButton';
export default function Drafts(){
 const [items,set]=useState<Draft[]>([]),[err,error]=useState(''),[ready,load]=useState(false);
 useEffect(()=>{let live=true,inflight=false;const controller=new AbortController();const refresh=async()=>{if(inflight)return;inflight=true;try{const ds=await request<Draft[]>('/drafts',{signal:controller.signal});if(live){set(ds);load(true);error('');}}catch(e){if(live)error(errorText(e));}finally{inflight=false;}};void refresh();const timer=setInterval(()=>void refresh(),2200);return()=>{live=false;controller.abort();clearInterval(timer);};},[]);
 return <><header className="heading row-between"><div><div className="eyebrow"><i/>KHÔNG GIAN LÀM VIỆC</div><h1>Bản nháp</h1><p>Mở lại nội dung, theo dõi tiến độ và duyệt phiên bản.</p></div><Link className="primary fit" href="/"><Plus size={16}/>Tạo nội dung</Link></header>{err&&<p className="error">{err}</p>}<div className="panel">{!ready?'Đang tải…':!items.length?'Chưa có bản nháp.':items.map(d=><div className="draft-row" key={d.id}><Link href={'/drafts/'+d.id} className="draft-list"><span className="icon-tile">{d.format==='post'?<FileText/>:<Clapperboard/>}</span><div><b>{d.title?.split('\n')[0]||(d.format==='post'?'Bài viết mới':'Video mới')}</b><small>{d.channel} · {new Date(d.created).toLocaleString('vi-VN')}</small></div><span className="status">{d.approved?'Đã duyệt':d.stage}</span><ArrowUpRight size={16}/></Link>{!d.published&&<DeleteDraftButton id={d.id} title={d.title?.split('\n')[0]||d.topic||'Bản nháp'} onDeleted={()=>set(current=>current.filter(item=>item.id!==d.id))}/>}</div>)}</div></>;
}
