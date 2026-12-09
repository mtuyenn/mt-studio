'use client';
import {Suspense,useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import {Users,Search,Save,Upload,Image as ImageIcon,FileText,Trash2,ArrowLeft,ArrowRight,LoaderCircle} from 'lucide-react';
import {request,send,errorText,defaults} from '../../lib/api';
import {voices} from '../../../../../shared/voices';
import type {Skill} from '../../../../../shared/types';
import type {CustomerAsset,TelegramCustomer} from '../../../../../shared/telegram';

type Workspace={customer:TelegramCustomer;profile:Skill|null;assets:CustomerAsset[]};
const emptyForm={name:'',instructions:'',brandName:'',color:defaults.color,voice:defaults.voice,tone:'',contact:'',preferred:'',avoid:'',logo:'',dictionary:''};
function profileForm(w:Workspace){const p=w.profile,s={...defaults,...p?.settings};return {name:p?.name||'Hồ sơ '+w.customer.name,instructions:p?.instructions||'',brandName:p?.settings.name||'',color:s.color,voice:s.voice,tone:s.tone,contact:s.contact,preferred:s.preferred,avoid:s.avoid,logo:s.logo,dictionary:Object.entries(s.dictionary||{}).map(([a,b])=>a+' = '+b).join('\n')};}
export default function Customers(){return <Suspense fallback={<p>Đang tải khách hàng…</p>}><CustomerManager/></Suspense>;}
function CustomerManager(){
 const params=useSearchParams(),initial=params.get('customer')||'';
 const [list,setList]=useState<{customers:(TelegramCustomer&{profile_name?:string})[];total:number;pageSize:number}|null>(null),[q,setQ]=useState(''),[page,setPage]=useState(1),[selected,setSelected]=useState(/^\d{1,24}$/.test(initial)?initial:'');
 const [loadedWorkspace,setWorkspace]=useState<Workspace|null>(null),[form,setForm]=useState(emptyForm),[saved,setSaved]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const workspace=loadedWorkspace?.customer.user_id===selected?loadedWorkspace:null;
 const dirty=!!workspace&&JSON.stringify(form)!==saved;
 useEffect(()=>{let live=true;const timer=setTimeout(()=>{request<typeof list>('/telegram/customers?'+new URLSearchParams({q,page:String(page)})).then(v=>{if(live&&v){setList(v);setSelected(old=>old||v.customers[0]?.user_id||'');}}).catch(e=>{if(live)setError(errorText(e));});},200);return()=>{live=false;clearTimeout(timer);};},[q,page]);
 useEffect(()=>{let live=true;if(selected)request<Workspace>('/telegram/customers/'+selected+'/workspace').then(w=>{if(live){setWorkspace(w);const f=profileForm(w);setForm(f);setSaved(JSON.stringify(f));}}).catch(e=>{if(live)setError(errorText(e));});return()=>{live=false;};},[selected]);
 async function reload(reset=false){const w=await request<Workspace>('/telegram/customers/'+selected+'/workspace');setWorkspace(w);if(reset){const f=profileForm(w);setForm(f);setSaved(JSON.stringify(f));}return w;}
 async function perform(action:()=>Promise<void>){setBusy(true);setError('');setNotice('');try{await action();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 function choose(id:string){if(id===selected)return;if(dirty&&!window.confirm('Hồ sơ chưa lưu. Chuyển khách và bỏ thay đổi?'))return;setError('');setNotice('');setSelected(id);}
 async function save(){await perform(async()=>{
  const dictionary:Record<string,string>={};
  for(const row of form.dictionary.split('\n').map(x=>x.trim()).filter(Boolean)){const at=row.indexOf('=');if(at<=0||!row.slice(at+1).trim())throw Error('Từ điển dùng mỗi dòng: Từ gốc = Cách đọc');dictionary[row.slice(0,at).trim()]=row.slice(at+1).trim();}
  await send('/telegram/customers/'+selected+'/profile',{name:form.name,instructions:form.instructions,settings:{name:form.brandName,color:form.color,voice:form.voice,tone:form.tone,contact:form.contact,preferred:form.preferred,avoid:form.avoid,logo:form.logo,dictionary}} , 'PUT');
  const w=await reload(true);setList(old=>old?{...old,customers:old.customers.map(c=>c.user_id===selected?{...c,skill_id:w.customer.skill_id,profile_name:w.profile?.name}:c)}:old);setNotice('Đã lưu hồ sơ. Các video đã tạo giữ nguyên hồ sơ trước đó.');
 });}
 return <div className="customer-page"><header className="heading row-between"><div><div className="eyebrow"><i/>MT STUDIO · KHÁCH HÀNG</div><h1>Hồ sơ & tư liệu khách</h1><p>Lưu thương hiệu và chọn lại tư liệu khi duyệt đơn mới.</p></div><Link className="subtle" href="/telegram">Đơn Telegram<ArrowRight size={15}/></Link></header>
  {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="feedback" role="status">{notice}</p>}
  <div className="customer-workspace"><aside className="panel customer-picker"><label className="search-field"><Search size={16}/><input aria-label="Tìm khách hoặc hồ sơ" placeholder="Tên khách, tài khoản hoặc hồ sơ…" value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></label>
   {!list?<p className="telegram-muted">Đang tải khách…</p>:!list.customers.length?<div className="telegram-empty"><Users/><p>Chưa có khách phù hợp. Khách gửi /start cho bot sẽ xuất hiện ở đây.</p></div>:list.customers.map(c=><button className={'customer-pick '+(c.user_id===selected?'selected':'')} key={c.user_id} disabled={busy} onClick={()=>choose(c.user_id)} aria-pressed={c.user_id===selected}><b>{c.name}</b><small>{c.username?'@'+c.username:c.user_id}</small><span>{c.profile_name||'Chưa có hồ sơ riêng'}</span></button>)}
   {list&&list.total>list.pageSize&&<div className="management-pagination"><button className="subtle" disabled={page===1} onClick={()=>setPage(p=>p-1)} aria-label="Trang khách trước"><ArrowLeft size={14}/></button><span>Trang {page}</span><button className="subtle" disabled={page*list.pageSize>=list.total} onClick={()=>setPage(p=>p+1)} aria-label="Trang khách sau"><ArrowRight size={14}/></button></div>}
  </aside><div className="customer-detail">{!workspace?<section className="panel telegram-empty"><Users/><p>{selected?'Đang tải hồ sơ…':'Chọn khách để quản lý hồ sơ và tư liệu.'}</p></section>:<>
   <section className="panel"><div className="row-between"><div><div className="eyebrow">{workspace.customer.username?'@'+workspace.customer.username:'ID '+workspace.customer.user_id}</div><h2>{workspace.customer.name}</h2></div><Link className="subtle" href={'/telegram?customer='+selected}>Xem đơn của khách</Link></div>
    <p className="telegram-muted">Hồ sơ áp dụng cho đơn mới được duyệt. Tư liệu trong kho chỉ được dùng khi bạn chọn thêm vào đơn.</p>
    <form onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={busy} className="customer-form"><div className="form-grid">
     <label>Tên hồ sơ<input required maxLength={240} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Tên thương hiệu<input maxLength={160} value={form.brandName} onChange={e=>setForm({...form,brandName:e.target.value})}/></label>
     <label>Màu thương hiệu<input type="color" value={form.color} onChange={e=>setForm({...form,color:e.target.value})}/></label><label>Giọng đọc<select value={form.voice} onChange={e=>setForm({...form,voice:e.target.value})}>{voices.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
     <label>Giọng văn<input maxLength={1000} placeholder="Rõ ràng, gần gũi…" value={form.tone} onChange={e=>setForm({...form,tone:e.target.value})}/></label><label>Thông tin liên hệ<input maxLength={1000} value={form.contact} onChange={e=>setForm({...form,contact:e.target.value})}/></label>
    </div>
    {form.logo&&<div className="customer-logo"><Image src={form.logo} alt="Logo đang chọn" width={64} height={64} unoptimized/><span>Logo thương hiệu</span><button type="button" className="subtle" onClick={()=>setForm({...form,logo:''})}>Bỏ chọn logo</button></div>}
    <label>Hướng dẫn riêng cho khách<textarea rows={4} maxLength={12000} value={form.instructions} onChange={e=>setForm({...form,instructions:e.target.value})} placeholder="Người xem, thông điệp, cách xưng hô và yêu cầu thương hiệu…"/></label>
    <div className="form-grid"><label>Nên dùng<textarea rows={2} maxLength={3000} value={form.preferred} onChange={e=>setForm({...form,preferred:e.target.value})}/></label><label>Cần tránh<textarea rows={2} maxLength={3000} value={form.avoid} onChange={e=>setForm({...form,avoid:e.target.value})}/></label></div>
    <details><summary>Cách đọc tên thương hiệu / từ đặc biệt</summary><label>Mỗi dòng: Từ gốc = Cách đọc<textarea rows={3} value={form.dictionary} onChange={e=>setForm({...form,dictionary:e.target.value})} placeholder="MT Studio = Em Ti Studio"/></label></details>
    <div className="row-between"><small className="telegram-muted">{dirty?'Có thay đổi chưa lưu.':workspace.profile?'Hồ sơ đã lưu.':'Chưa lưu hồ sơ riêng cho khách.'}</small><button className="primary fit" disabled={busy||!form.name.trim()||!dirty}><Save size={15}/>Lưu hồ sơ</button></div>
   </fieldset></form></section>
   {workspace.profile&&<section className="panel"><h2>Kênh đăng của hồ sơ</h2><p>Gắn tài khoản và quản lý kết nối riêng cho {workspace.profile.name}.</p><Link className="subtle" href={'/integrations?profile='+workspace.profile.id}>Quản lý tài khoản đăng</Link></section>}
   <section className="panel customer-library"><div className="row-between"><div><h2>Kho tư liệu</h2><p className="telegram-muted">Logo, ảnh sản phẩm và PDF · tối đa 12 MB mỗi tệp.</p></div><label className={'subtle asset-upload '+(busy?'disabled':'')}><Upload size={15}/>{busy?'Đang xử lý…':'Thêm tư liệu'}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;void perform(async()=>{const body=new FormData();body.append('file',file);await request('/telegram/customers/'+selected+'/assets',{method:'POST',body});await reload();setNotice('Đã thêm tư liệu vào kho của khách.');});}}/></label></div>
    {!workspace.assets.length?<div className="telegram-empty"><ImageIcon/><p>Chưa có tư liệu. Thêm file hoặc lưu ảnh/PDF từ một đơn đã nhận.</p></div>:<div className="customer-assets">{workspace.assets.map(asset=><article key={asset.id} className="customer-asset"><a href={asset.media} target="_blank" rel="noreferrer" className="asset-preview">{asset.kind==='image'?<Image src={asset.media} alt={asset.label} width={200} height={110} unoptimized/>:<FileText size={38}/>}</a><b>{asset.label}</b><small>{(asset.bytes/1024).toFixed(0)} KB</small><div>{asset.kind==='image'&&<button className="subtle" disabled={busy} onClick={()=>{setForm({...form,logo:asset.media});setNotice('Đã chọn logo. Bấm Lưu hồ sơ để giữ thay đổi.');}}>Chọn làm logo</button>}<button className="subtle" disabled={busy} aria-label={'Xóa '+asset.label+' khỏi kho'} onClick={()=>{if(window.confirm('Xóa tư liệu khỏi kho? File đang được dự án hoặc hồ sơ sử dụng vẫn được giữ.'))void perform(async()=>{await send('/telegram/customers/'+selected+'/assets/'+asset.id,{},'DELETE');await reload();setNotice('Đã xóa tư liệu khỏi kho.');});}}><Trash2 size={14}/></button></div></article>)}</div>}
   </section>
  </>}</div></div>
  {busy&&<p className="management-busy" role="status"><LoaderCircle size={14} className="spin"/>Đang lưu thay đổi…</p>}
 </div>;
}
