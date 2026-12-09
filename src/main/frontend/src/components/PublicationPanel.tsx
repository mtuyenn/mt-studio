'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import type {Detail} from '../../../../shared/types';
import type {PublicationView,PublicationRequest,PublicationTarget,YoutubeSettings,PublicationAttempt} from '../../../../shared/publishing';
import {request,send,errorText} from '../lib/api';
import './Publishing.css';
const labels:Record<string,string>={preparing:'Đang upload',sending:'Đang gửi lịch',uncertain:'Cần đối soát',scheduled:'Đã lên lịch',failed:'Có lỗi',published:'Đã đăng'};
const vn=(s:string)=>new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(s));
const nextTime=()=>new Date(Date.now()+10*60000+7*3600000).toISOString().slice(0,16);
const noAccounts:PublicationView['accounts']=[];
type Entry={selected:boolean;when:string;caption:string;ai:boolean;title:string;youtubePrivacy:YoutubeSettings['privacy'];category:YoutubeSettings['categoryId'];madeForKids:boolean};
type Props={draft:Detail;disabled?:boolean;onChanged?:()=>void};
export default function PublicationPanel(props:Props){return <PublicationForm key={props.draft.id+':'+props.draft.output?.id} {...props}/>;}
function PublicationForm({draft,disabled=false,onChanged}:Props){
 const [view,setView]=useState<PublicationView|null>(null),[entries,setEntries]=useState<Record<string,Entry>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [review,setReview]=useState<PublicationRequest|null>(null),[confirmed,setConfirmed]=useState(false),[resolution,setResolution]=useState<Record<string,{postId:string;checked:boolean}>>({});
 const route='/drafts/'+draft.id,revision=draft.output?.id;
 const acceptView=useCallback((value:PublicationView)=>{setView(value);setEntries(previous=>{const next={...previous};for(const a of value.accounts)if(!next[a.id]){const channel=({tiktok:'TikTok',facebook:'Facebook',threads:'Threads',youtube:'YouTube',instagram:'Instagram'} as const)[a.platform];next[a.id]={selected:false,when:nextTime(),caption:channel===draft.channel?(draft.output?.caption||''):((draft.plan?.captions as Record<string,string>|undefined)?.[channel]||draft.output?.caption||''),ai:true,title:(draft.output?.caption||'').split('\n')[0].slice(0,100),youtubePrivacy:'public',category:'22',madeForKids:false};}return next;});},[draft.channel,draft.plan?.captions,draft.output?.caption]);
 useEffect(()=>{let active=true;let timer:ReturnType<typeof setTimeout>;
  const load=async()=>{try{const value=await request<PublicationView>(route+'/publication');if(active)acceptView(value);}catch(e){if(active)setError(errorText(e));}finally{if(active)timer=setTimeout(load,10000);}};
  void load();return()=>{active=false;clearTimeout(timer);};
 },[route,acceptView]);
 const accounts=view?.accounts||noAccounts;
 async function refresh(){acceptView(await request<PublicationView>(route+'/publication'));onChanged?.();}
 function update(id:string,change:Partial<Entry>){setEntries(p=>({...p,[id]:{...p[id],...change}}));setReview(null);setConfirmed(false);setNotice('');}
 async function perform(work:()=>Promise<void>){setBusy(true);setError('');setNotice('');try{await work();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 function selection():PublicationRequest{
  const targets:PublicationTarget[]=accounts.filter(a=>entries[a.id]?.selected).map(a=>{const e=entries[a.id];if(!e.when)throw Error('Chọn giờ đăng cho '+a.name);return {accountId:a.id,scheduledAt:new Date(e.when+':00+07:00').toISOString(),caption:e.caption,isAiGenerated:e.ai,...(a.platform==='youtube'?{youtube:{title:e.title,privacy:e.youtubePrivacy,madeForKids:e.madeForKids,categoryId:e.category}}:{})};});
  if(!targets.length)throw Error('Chọn ít nhất một tài khoản đích');if(!revision)throw Error('Chưa có bản dựng');return {expectedRevision:revision,targets,confirmed:true};
 }
 async function resolve(a:PublicationAttempt,outcome:'scheduled'|'not-created'){
  const state=resolution[a.id]||{postId:'',checked:false};await perform(async()=>{await send(route+'/publication/'+a.id+'/resolve',{outcome,postId:state.postId,confirmed:true});await refresh();setResolution(p=>({...p,[a.id]:{postId:'',checked:false}}));});
 }
 const locked=busy||disabled||!draft.output?.approved||['running','queued'].includes(draft.status);
 return <section id="publication" className={'panel '+'publishing-section'} aria-label="Đăng video nhiều kênh">
  <div className={'publishing-bar'}><div><h2>Đăng lên các kênh</h2><p className={'publishing-muted'}>Chọn tài khoản thuộc hồ sơ, giờ Việt Nam và caption cho từng kênh.</p></div><Link className="subtle" href={'/integrations'+(draft.skill?'?profile='+draft.skill.id:'')}>Quản lý tài khoản</Link></div>
  {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="feedback" role="status">{notice}</p>}
  {!view?<p role="status">Đang tải kênh đăng…</p>:<>
   {!view.enabled&&<p className={'publishing-banner'}>Đăng thật đang tắt. Bạn vẫn có thể chọn và kiểm tra lịch; chưa có lịch nào được gửi ra ngoài từ thao tác kiểm tra.</p>}
   {!view.profileId?<p className={'publishing-empty'}>Video chưa gắn hồ sơ khách hàng. Cần chọn đúng hồ sơ trước khi kết nối tài khoản đăng.</p>:!accounts.some(a=>a.enabled)?<p className={'publishing-empty'}>Hồ sơ này chưa có tài khoản đăng đang hoạt động. <Link href={'/integrations?profile='+view.profileId}>Gắn tài khoản vào hồ sơ</Link>.</p>:<>
    {!draft.output?.approved&&<p className={'publishing-banner'}>Duyệt bản dựng hiện tại trước khi kiểm tra lịch.</p>}{disabled&&<p className={'publishing-muted'}>Lưu các thay đổi trong bản dựng trước khi lên lịch.</p>}
    <fieldset disabled={locked} style={{border:0,padding:0,minWidth:0}}>{accounts.filter(a=>a.enabled).map(a=>{const e=entries[a.id];if(!e)return null;const existing=view.attempts.find(p=>p.accountId===a.id&&p.revision===revision),hasSchedule=existing&&!existing.canRetry;return <div className={'publishing-target'} key={a.id}>
     <label className={'publishing-choice'}><input type="checkbox" checked={e.selected} disabled={!!hasSchedule} onChange={event=>update(a.id,{selected:event.target.checked})}/>{a.name}<span className={'publishing-muted'}>{a.platform}</span>{existing&&<span className={'publishing-state'}>{labels[existing.status]}</span>}</label>
     {hasSchedule&&<p className={'publishing-muted'}>Phiên bản này đã có lượt đăng cho tài khoản. Xem kết quả bên dưới.</p>}
     {e.selected&&!hasSchedule&&<div className={'publishing-fields'}>
      <label>Giờ đăng · {a.name}<input aria-label={'Giờ đăng · '+a.name} type="datetime-local" value={e.when} onChange={event=>update(a.id,{when:event.target.value})}/><small className={'publishing-muted'}>Giờ Việt Nam · UTC+7</small></label>
      <label className={'publishing-wide'}>Caption · {a.name}<textarea rows={3} maxLength={a.platform==='threads'?500:2200} value={e.caption} onChange={event=>update(a.id,{caption:event.target.value})}/></label>
      {['tiktok','youtube','instagram'].includes(a.platform)&&<label className="publishing-choice publishing-wide"><input type="checkbox" checked={e.ai} onChange={event=>update(a.id,{ai:event.target.checked})}/>Khai báo nội dung tạo bằng AI · {a.name}</label>}
      {a.platform==='tiktok'&&<p className="publishing-muted publishing-wide">Đăng tự động bằng Buffer. API Buffer chưa cho Studio đặt riêng quyền riêng tư, bình luận, Duet/Stitch hoặc gắn giỏ; kiểm tra thiết lập tài khoản trong Buffer/TikTok trước khi xác nhận.</p>}
      {a.platform==='youtube'&&<>
       <label className="publishing-wide">Tiêu đề YouTube · {a.name}<input maxLength={100} value={e.title} onChange={event=>update(a.id,{title:event.target.value})}/></label>
       <label>Quyền riêng tư YouTube<select value={e.youtubePrivacy} onChange={event=>update(a.id,{youtubePrivacy:event.target.value as YoutubeSettings['privacy']})}><option value="public">Công khai</option><option value="unlisted">Không công khai</option><option value="private">Riêng tư</option></select></label>
       <label>Danh mục YouTube<select value={e.category} onChange={event=>update(a.id,{category:event.target.value as YoutubeSettings['categoryId']})}><option value="22">Con người & blog</option><option value="27">Giáo dục</option><option value="28">Khoa học & công nghệ</option><option value="26">Hướng dẫn & phong cách</option><option value="24">Giải trí</option></select></label>
       <label className="publishing-choice publishing-wide"><input type="checkbox" checked={e.madeForKids} onChange={event=>update(a.id,{madeForKids:event.target.checked})}/>Video dành cho trẻ em</label>
      </>}
     </div>}
    </div>;})}<button className="subtle" onClick={()=>void perform(async()=>{const value=selection();await send(route+'/publication/preview',value);setReview(value);setConfirmed(false);})}>Kiểm tra lịch</button></fieldset>
    {review&&<div className={'publishing-review'}><h3>Xem lại trước khi gửi</h3>{review.targets.map(t=>{const a=accounts.find(a=>a.id===t.accountId);return <div key={t.accountId}><b>{a?.name} · {vn(t.scheduledAt)}</b><p className={'publishing-caption'}>{t.caption}</p>{t.youtube&&<small>YouTube Shorts · {t.youtube.title} · {t.youtube.privacy} · {t.youtube.madeForKids?'Dành cho trẻ em':'Không dành riêng cho trẻ em'}</small>}</div>;})}<label className={'publishing-choice'}><input type="checkbox" checked={confirmed} disabled={locked||!view.enabled} onChange={event=>setConfirmed(event.target.checked)}/>Tôi duyệt đúng phiên bản, tài khoản, nội dung và giờ đăng ở trên.</label><button className="primary fit" disabled={locked||!view.enabled||!confirmed} onClick={()=>void perform(async()=>{const result=await send<{message:string}>(route+'/dispatch',review);setNotice(result.message);setReview(null);setConfirmed(false);setEntries(p=>Object.fromEntries(Object.entries(p).map(([id,e])=>[id,{...e,selected:false}])));await refresh();})}>{busy?'Đang gửi…':'Xác nhận lên lịch'}</button></div>}
   </>}
   <div className={'publishing-bar'} style={{marginTop:24}}><h3>Kết quả từng kênh</h3><button className="subtle" disabled={busy} onClick={()=>void perform(async()=>{const result=await send<{checked:boolean}>(route+'/publication/refresh',{});await refresh();setNotice(result.checked?'Đã đối chiếu với Buffer.':'Chưa đến lượt đối soát tiếp theo. Hệ thống kiểm tra tối đa mỗi 5 phút.');})}>Đối chiếu Buffer</button></div>
   {!view.attempts.length?<p className={'publishing-muted'}>Chưa có lượt đăng.</p>:<div className={'publishing-tableWrap'}><table className={'publishing-table'}><thead><tr><th>Tài khoản / phiên bản</th><th>Giờ Việt Nam</th><th>Trạng thái</th></tr></thead><tbody>{view.attempts.map(a=><tr key={a.id}><td><b>{a.accountName}</b><div className={'publishing-muted'}>{a.platform} · {a.revision}</div></td><td>{a.scheduledAt?vn(a.scheduledAt):'Lịch cũ'}</td><td><span className={'publishing-state'+' '+('publishing-'+a.status)}>{labels[a.status]}</span>{a.url&&<div><a href={a.url} target="_blank" rel="noreferrer">Xem bài đã đăng</a></div>}{a.error&&<p>{a.error}</p>}{a.checkedAt&&<div className={'publishing-muted'}>Đối soát: {vn(a.checkedAt)}</div>}{a.postId&&<small className={'publishing-muted'}>Mã Buffer: {a.postId}</small>}{a.canRetry&&a.revision===revision&&accounts.some(c=>c.id===a.accountId&&c.enabled)&&<div><button className="subtle" disabled={locked} onClick={()=>{update(a.accountId!,{selected:true,when:nextTime(),caption:a.caption});document.getElementById('publication')?.scrollIntoView({behavior:'smooth'});}}>Chọn lại giờ và thử kênh này</button></div>}</td></tr>)}</tbody></table></div>}
   {view.attempts.filter(a=>a.status==='uncertain').map(a=>{const state=resolution[a.id]||{postId:'',checked:false};return <div className={'publishing-resolve'} key={a.id}><h3>Cần kiểm tra kết quả đăng</h3><p>{a.accountName}: chưa xác định đã tạo lịch chưa. Kiểm tra đúng tài khoản trên Buffer; hệ thống không tự gửi lại.</p><label>Mã bài hoặc lịch đã tìm thấy trên Buffer<input type="text" value={state.postId} onChange={event=>setResolution(p=>({...p,[a.id]:{...state,postId:event.target.value}}))}/></label><button className="subtle" disabled={busy||!state.postId.trim()} onClick={()=>void resolve(a,'scheduled')}>Xác nhận đã có lịch này</button><label className={'publishing-choice'}><input type="checkbox" checked={state.checked} onChange={event=>setResolution(p=>({...p,[a.id]:{...state,checked:event.target.checked}}))}/>Tôi đã kiểm tra Buffer và chắc chắn yêu cầu này chưa tạo lịch/bài.</label><button className="subtle" disabled={busy||!state.checked} onClick={()=>void resolve(a,'not-created')}>Xác nhận chưa tạo, cho phép gửi lại</button></div>;})}
  </>}
 </section>;
}
