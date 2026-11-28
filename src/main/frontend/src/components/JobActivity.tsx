'use client';
import {useEffect,useState} from 'react';
import type {Detail} from '../../../../shared/types';
export default function JobActivity({draft}:{draft:Detail|null}){
 const [now,setNow]=useState(0),active=draft?.state.activity;
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
 if(!active)return null;
 const seconds=Math.max(0,Math.floor((active.finished?active.elapsedMs:(now||active.started)-active.started)/1000));
 return <div aria-live="polite"><p><b>{active.label}</b>{active.activeCount>1?' · '+active.activeCount+' tác vụ đang chạy':''} · {seconds} giây{active.status==='failed'?' · Gặp lỗi':active.status==='done'?' · Hoàn tất':''}</p><small>{active.reason}</small></div>;
}
