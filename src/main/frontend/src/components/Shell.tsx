'use client';
import {useEffect,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Layers3,SquarePen,FolderOpen,Workflow,ChevronRight,Menu,HardDrive,MessagesSquare,Users,ListVideo} from 'lucide-react';
import {request} from '../lib/api';
const items=[
 {href:'/',title:'Tạo nội dung',icon:SquarePen},
 {href:'/drafts',title:'Bản nháp',icon:FolderOpen},
 {href:'/production',title:'Điều phối sản xuất',icon:ListVideo},
 {href:'/telegram',title:'Đơn Telegram',icon:MessagesSquare},
 {href:'/customers',title:'Hồ sơ khách hàng',icon:Users},
 {href:'/integrations',title:'Tự động & Đa kênh',icon:Workflow},
];
export default function Shell({children}:{children:ReactNode}){
 const path=usePathname(),[open,menu]=useState(false),[online,status]=useState<boolean|null>(null);
 useEffect(()=>{let active=true;const ping=()=>request('/health').then(()=>{if(active)status(true);}).catch(()=>{if(active)status(false);});void ping();const timer=setInterval(ping,15000);return()=>{active=false;clearInterval(timer);};},[]);
 const current=items.find(i=>i.href==='/'?path==='/':path.startsWith(i.href));
 const links=items.map(({href,title,icon:Icon})=><Link key={href} title={title} aria-label={title} href={href} aria-current={current?.href===href?'page':undefined} onClick={()=>menu(false)}><Icon size={18}/><span>{title}</span></Link>);
 return <div className={path.startsWith('/drafts/')?'shell editing':'shell'}>{open&&<button className="scrim" aria-label="Đóng điều hướng" onClick={()=>menu(false)}/>}<aside className={'sidebar '+(open?'open':'')}><Link href="/" className="wordmark" aria-label="MT Studio"><span><Layers3 size={24} strokeWidth={2.4}/></span>MT<span className="light">Studio</span></Link>
 <div className="nav-label">WORKSPACE</div><nav>{links.slice(0,5)}</nav><div className="nav-label">TỰ ĐỘNG HÓA</div><nav>{links.slice(5)}</nav><div className="workspace"><span className="workspace-icon"><HardDrive size={17}/></span><div><b>Studio cục bộ</b><small>AI Tự Do · Đa Lĩnh Vực</small></div></div></aside>
 <div className="main"><div className="topbar"><button className="menu-button" aria-label="Mở điều hướng" onClick={()=>menu(true)}><Menu size={20}/></button><span>Workspace</span><ChevronRight size={13}/><b>{current?.title||'Studio'}</b><div className={'connection '+(online?'live':'')}><i/>{online===null?'Đang kết nối':online?'Đã kết nối':'Mất kết nối'}</div></div><main className="content">{children}</main></div></div>;
}
