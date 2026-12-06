'use client';
import {useEffect,useRef,useState} from 'react';
import {MessagesSquare,Download,LoaderCircle,KeyRound,X,Check} from 'lucide-react';
import type {TelegramStatus} from '../../../../shared/telegram';
import {send,errorText} from '../lib/api';
import './telegram-connection.css';

export default function TelegramConnection({status,onRefresh}:{status?:TelegramStatus;onRefresh:()=>Promise<unknown>}){
 const [busy,setBusy]=useState(false),[open,setOpen]=useState(false),[password,setPassword]=useState(''),[remember,setRemember]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const vps=status?.vps,online=vps?.state==='connected',working=busy||vps?.state==='connecting';
 useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal();if(!open&&dialog.current?.open)dialog.current.close();},[open]);
 function close(){if(busy)return;setOpen(false);setPassword('');setError('');trigger.current?.focus();}
 async function sync(withPassword=false){
  setBusy(true);setError('');setNotice('');
  try{
   const result=await send<{message:string}>('/telegram/connection',withPassword?{password,remember}:{});
   setPassword('');setOpen(false);setNotice(result.message);await onRefresh();trigger.current?.focus();
  }catch(e){setError(errorText(e));}finally{setBusy(false);}
 }
 function connect(){if(!vps?.hasCredential&&!online){setError('');setOpen(true);}else void sync();}
 return <>
  <section className="tg-connect" aria-label="Kết nối và lấy đơn Telegram">
   <span className="tg-connect-icon"><MessagesSquare size={23}/></span>
   <div className="tg-connect-identity"><b>{status?.username?'@'+status.username:'Bot Telegram'}</b><span>{!status?'Đang kiểm tra kết nối…':vps?'Bot trên VPS nhận yêu cầu kể cả khi máy này tắt.':status.connected?'Đang nhận yêu cầu từ Telegram':'Chưa kết nối bot Telegram'}</span></div>
   <span className={'tg-connect-state '+(online||!vps&&status?.connected?'online':'')}><i/>{working?'Đang kết nối…':online||!vps&&status?.connected?'Đã kết nối':'Chưa kết nối máy này'}</span>
   {vps&&<div className="tg-connect-actions"><button ref={trigger} className="primary fit" disabled={working} onClick={connect}>{working?<LoaderCircle size={16} className="spin"/>:<Download size={16}/>}<span>{busy?'Đang lấy đơn…':vps.state==='connecting'?'Đang kết nối…':'Lấy đơn từ Telegram'}</span></button><button className="subtle" disabled={working} onClick={()=>{setError('');setNotice('');setOpen(true);}}><KeyRound size={15}/>Mật khẩu VPS</button></div>}
   {vps&&<p className="tg-connect-hint">{working?'Đang kết nối máy này với VPS và cập nhật yêu cầu của khách.':vps.lastSyncedAt?'Đồng bộ gần nhất: '+new Date(vps.lastSyncedAt).toLocaleTimeString('vi-VN')+'. Đơn mới tiếp tục được cập nhật khi Studio đang mở.':'Bấm Lấy đơn từ Telegram để kết nối và cập nhật đơn về Studio.'}</p>}
  </section>
  {notice&&<p className="tg-connect-feedback" role="status"><Check size={16}/>{notice}</p>}
  {error&&!open&&<p className="error" role="alert">{error}</p>}
  <dialog ref={dialog} className="tg-password-dialog" aria-labelledby="tg-password-title" onCancel={e=>{if(busy)e.preventDefault();else close();}}>
   <form onSubmit={e=>{e.preventDefault();void sync(true);}}>
    <div className="tg-password-heading"><div><div className="eyebrow">KẾT NỐI VPS</div><h2 id="tg-password-title">Lấy đơn về MT Studio</h2></div><button type="button" className="subtle" aria-label="Đóng kết nối VPS" disabled={busy} onClick={close}><X size={18}/></button></div>
    <p>Nhập mật khẩu VPS. Studio sẽ kết nối và lấy yêu cầu, tư liệu, phản hồi của khách về máy này.</p>
    <label className="tg-password-field">Mật khẩu VPS<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={256} autoComplete="off" disabled={busy}/></label>
    <label className="tg-remember"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)} disabled={busy}/><span>Nhớ kết nối trên máy này<small>Mật khẩu được mã hóa bằng tài khoản Windows hiện tại.</small></span></label>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="tg-password-footer"><button className="subtle" type="button" disabled={busy} onClick={close}>Để sau</button><button className="primary fit" type="submit" disabled={busy||!password}>{busy?<LoaderCircle className="spin" size={16}/>:<Download size={16}/>} {busy?'Đang kết nối…':'Kết nối và lấy đơn'}</button></div>
   </form>
  </dialog>
 </>;
}
