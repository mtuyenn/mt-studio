'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {FileText,Clapperboard,ArrowUpRight,Plus} from 'lucide-react';
import type {Draft} from '../../../../../shared/types';
import {request,errorText} from '../../lib/api';
export default function Drafts(){
 const [items,set]=useState<Draft[]>([]),[err,error]=useState(''),[ready,load]=useState(false);
 useEffect(()=>{let live=true;const refresh=()=>request<Draft[]>('/drafts').then(ds=>{if(live){set(ds);load(true);error('');}}).catch(e=>{if(live)error(errorText(e));});refresh();const timer=setInterval(refresh,2200);return()=>{live=false;clearInterval(timer);};},[]);
 return <><header className="heading row-between"><div><div className="eyebrow"><i/>KHÔNG GIAN LÀM VIỆC</div><h1>Bản nháp</h1><p>Mở lại nội dung, theo dõi tiến độ và duyệt phiên bản.</p></div><Link className="primary fit" href="/"><Plus size={16}/>Tạo nội dung</Link></header>{err&&<p className="error">{err}</p>}<div className="panel">{!ready?'Đang tải…':!items.length?'Chưa có bản nháp.':items.map(d=><Link key={d.id} href={'/drafts/'+d.id} className="draft-list"><span className="icon-tile">{d.format==='post'?<FileText/>:<Clapperboard/>}</span><div><b>{d.title?.split('\n')[0]||(d.format==='post'?'Bài viết mới':'Video mới')}</b><small>{d.channel} · {new Date(d.created).toLocaleString('vi-VN')}</small></div><span className="status">{d.approved?'Đã duyệt':d.stage}</span><ArrowUpRight size={16}/></Link>)}</div></>;
}
