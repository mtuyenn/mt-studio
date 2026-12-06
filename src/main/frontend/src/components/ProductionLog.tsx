'use client';
import {useEffect,useState} from 'react';
import './ProductionLog.css';
import type {Detail} from '../../../../shared/types';

const short=(text:string)=>{const s=text.replace(/\s+/g,' ').trim();return s.length>180?s.slice(0,177)+'…':s;};
type Agent={id:string;model:string;started:number;lastSignal:number;deadlineAt:number;phase:string;filesRead:number;imagesRead:number;taskKey?:string;dispatch?:string};
type Task={label:string;sceneId?:string;round?:number;status:string;started:number;finished?:number};
type Event=Detail['events'][number]&{modelUsage?:{dispatch?:string;started:number;elapsedMs:number;outcome:string;usage?:{total_tokens?:number}}};
export default function ProductionLog({draft}:{draft:Detail}){
 const [now,clock]=useState(0),[shown,show]=useState(20);
 useEffect(()=>{if(draft.status!=='running')return;clock(Date.now());const timer=setInterval(()=>clock(Date.now()),1000);return()=>clearInterval(timer);},[draft.status]);
 const events=draft.events as Event[];
 const calls=events.flatMap(event=>event.modelUsage&&(event.modelUsage.dispatch===draft.state.dispatchrun||!event.modelUsage.dispatch&&event.modelUsage.started>=Number(draft.state.dispatched||0))?[event.modelUsage]:[]);
 const agents=draft.status==='running'?(Object.values(draft.state.agents||{}) as Agent[]).filter(a=>!a.dispatch||a.dispatch===draft.state.dispatchrun):[];
 const tasks=Object.values(draft.state.taskactivity||{}) as Task[];
 const review=draft.state.visualreview||draft.state.repairs?.rounds?.at(-1)?.findings;
 const findings=(review?.issues||[]).filter((i:{blocking?:boolean})=>i.blocking);
 const scene=(id:string)=>draft.state.timeline?.tracks.visual.find((c:{scene:string})=>c.scene===id)?.label||draft.output?.timeline.tracks.visual.find(c=>c.scene===id)?.label||id;
 const history=tasks.length?tasks.filter(t=>t.status!=='running').sort((a,b)=>(b.finished||0)-(a.finished||0)).slice(0,5).map(t=>({label:t.label+(t.sceneId?' · '+scene(t.sceneId):''),time:t.finished||t.started,status:t.status==='failed'?'Lỗi':'Đã xong',detail:Math.round(((t.finished||t.started)-t.started)/1000)+' giây'})):
  events.filter(e=>e.agent==='n8n'||e.agent==='Thời gian').slice(-5).reverse().map(e=>({label:short(e.message.split(' · ')[0]),time:Date.parse(e.created),status:/· failed$/.test(e.message)?'Lỗi':e.agent==='Thời gian'?'Đã xong':'Bắt đầu',detail:e.message.match(/· (\d+ giây) ·/)?.[1]||''}));
 const time=(n:number)=>new Date(n).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false});
 return <section className="production-log" aria-label="Nhật ký xử lý">
  <div className="row-between"><h3>Nhật ký xử lý</h3><small>AI: {calls.length} lượt kết thúc{agents.length?' · đang chạy '+agents.length:''}{calls.some(c=>c.outcome!=='success')?' · dừng/lỗi '+calls.filter(c=>c.outcome!=='success').length:''}</small></div>
  {agents.map(agent=><div className="agent-signal" key={agent.id}>
   <strong>{agent.phase==='reading'?'AI đang đọc tư liệu':agent.phase==='result'?'AI đã trả kết quả, đang kiểm tra':'AI đang xử lý'} · {agent.model}</strong>
   <small>Đã đọc {agent.filesRead} tệp, {agent.imagesRead} ảnh{now?' · phản hồi gần nhất '+Math.max(0,Math.floor((now-agent.lastSignal)/1000))+' giây trước':''}{now?' · còn tối đa '+Math.max(0,Math.ceil((agent.deadlineAt-now)/1000))+' giây':''}</small>
  </div>)}
  {findings.length>0&&<div className="qa-findings"><h4>Điểm QA cần kiểm tra · {findings.length}</h4>{findings.slice(0,3).map((finding:{scene:number;reason:string},i:number)=><details key={i}><summary>{scene(draft.state.timeline?.tracks.visual[finding.scene-1]?.scene||'Cảnh '+finding.scene)} · {short(finding.reason)}</summary><p>{finding.reason}</p></details>)}</div>}
  {history.length?<ol>{history.map((entry,i)=><li key={i}><time>{time(entry.time)}</time><span>{entry.label}</span><small>{entry.status}{entry.detail?' · '+entry.detail:''}</small></li>)}</ol>:<p>Chưa có bước nào hoàn tất.</p>}
  <details><summary>Chi tiết kỹ thuật · {events.length} bản ghi</summary><div className="technical-log">{events.slice(-shown).reverse().map((event,i)=><details key={i}><summary><time>{time(Date.parse(event.created))}</time> {event.agent} · {short(event.message)}</summary><p>{event.message}</p>{event.modelUsage&&<pre>{JSON.stringify(event.modelUsage,null,2)}</pre>}</details>)}{events.length>shown&&<button className="subtle" onClick={()=>show(shown+20)}>Xem 20 bản ghi trước</button>}</div></details>
 </section>;
}
