'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowRight,CloudUpload,FileText,Clapperboard,ImagePlus,Link2,AlignLeft,X,Sparkles,ChevronRight,Layers,Plus,LoaderCircle,Check,AudioLines,Music2,Download} from 'lucide-react';
import {defaultChannelProfile,type Format,type Channel,type Skill} from '../../../../shared/types';
import {defaultVoice,voices} from '../../../../shared/voices';
import VoiceSamples from './VoiceSamples';
import {errorText,request} from '../lib/api';

export default function Studio(){
 const router=useRouter(),input=useRef<HTMLInputElement>(null);
 const [files,filesTo]=useState<File[]>([]);
 const [text,write]=useState('');
 const [urls,links]=useState('');
 const [tab,selectTab]=useState('text');
 const [format,formatTo]=useState<Format>('video');
 const [channel,channelTo]=useState<Channel>('TikTok');
 const [channelChoice,setChannelChoice]=useState('default');
 const [customChannelName,setCustomChannelName]=useState('');
 const [channelTopic,setChannelTopic]=useState(defaultChannelProfile.topic);
 const channelName=channelChoice==='default'?defaultChannelProfile.name:customChannelName.trim();
 const [busy,working]=useState(false);
 const [error,report]=useState('');
 const [drag,dragTo]=useState(false);
 const [topic,setTopic]=useState('');
 const [voice,setVoice]=useState('');
 const [customerSkills,setCustomerSkills]=useState<Skill[]>([]),[skillId,setSkillId]=useState('');
 const [customerInstructions,setCustomerInstructions]=useState<Record<string,string>>({});
 const instructionKey=skillId+':'+channelChoice;
 useEffect(()=>{let live=true;request<Skill[]>('/skills').then(skills=>{if(live)setCustomerSkills(skills);}).catch(e=>{if(live)report(errorText(e));});return()=>{live=false;};},[]);

 function add(items:File[]){
  if(items.some(f=>!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.type)||f.size>12*1024*1024)){
   report('Chọn JPG, PNG, WEBP hoặc PDF, tối đa 12 MB mỗi tệp.');
   return;
  }
  filesTo(prev=>[...prev,...items].slice(0,10));
  report('');
 }

 async function create(){
  if(!channelName){report('Nhập tên kênh cho nội dung này.');return;}
  if(!files.length&&!text.trim()&&!urls.trim()&&!topic.trim()){
   report('Hãy tải ảnh/PDF, dán URL, nhập nội dung hoặc gõ ý tưởng để AI tự do sáng tạo.');
   return;
  }
  working(true);report('');
  try{
   const body=new FormData();
   body.set('format',format);
   body.set('channel',channel);
   body.set('channelName',channelName);
   body.set('channelTopic',channelTopic.trim());
   body.set('channelPreset',channelChoice==='default'?'chuyen-doi-so-viet':'custom');
   if(skillId)body.set('skillId',skillId);
   if(customerInstructions[instructionKey]?.trim())body.set('channelInstructions',customerInstructions[instructionKey].trim());
   body.set('template','auto');
   body.set('text',text);
   body.set('urls',urls);
   if(topic.trim())body.set('topic',topic.trim());
   if(format==='video'&&voice)body.set('voice',voice);
   files.forEach(f=>body.append('files',f));
   const d=await request<{id:string}>('/drafts',{method:'POST',body});
   router.push('/drafts/'+d.id);
  }catch(e){
   report(errorText(e));
   working(false);
  }
 }

 return <>
  <header className="heading create-head">
   <div>
    <div className="eyebrow"><i/>AI CREATIVE STUDIO</div>
    <h1>Tạo nội dung tự do</h1>
    <p>Không gò bó khuôn mẫu — AI tự phân tích tư liệu mọi lĩnh vực và thiết kế đồ họa chuyển động theo đúng nền tảng.</p>
   </div>
   <section className="action-panel">
    <div><b>{format==='post'?'Bài viết':'Video ngắn'}</b><ChevronRight size={14}/>{channel}</div>
    <button className="primary" onClick={create} disabled={busy}>
     {busy?<LoaderCircle className="spin"/>:<Plus/>}
     {format==='post'?'Tạo bài viết':'Tạo video'}
     <ArrowRight size={17}/>
    </button>
    {error&&<p className="error" role="alert">{error}</p>}
   </section>
  </header>

  <div className="studio-grid create-grid">
   <div className="stack">
    <section className="panel">
     <h3>Định dạng sản xuất</h3>
     <div className="formats">
      {(['video','post'] as const).map(k=>(
       <button key={k} className={format===k?'selected':''} aria-pressed={format===k} onClick={()=>formatTo(k)}>
        {k==='post'?<FileText/>:<Clapperboard/>}
        {k==='post'?'Bài viết':'Video ngắn 9:16'}
        {format===k&&<Check size={15}/>}
       </button>
      ))}
     </div>
     <label className="topic-field">
      Định hướng ý tưởng / góc khai thác (tùy chọn — bỏ trống để AI tự chọn từ tư liệu)
      <input
       placeholder="Ví dụ: Vì sao nước biển mặn, giải thích tìm kiếm nhị phân, giới thiệu lợi ích sản phẩm…"
       maxLength={240}
       value={topic}
       onChange={e=>setTopic(e.target.value)}
      />
     </label>
    </section>

    <section className="panel">
     <div className="sect-title"><span className="icon-tile"><ImagePlus/></span><h2>Tư liệu đầu vào</h2></div>
     <input ref={input} hidden type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{add(Array.from(e.target.files||[]));e.target.value='';}}/>
     <button type="button" className={'drop '+(drag?'over':'')} onClick={()=>input.current?.click()} onDragOver={e=>{e.preventDefault();dragTo(true);}} onDragLeave={()=>dragTo(false)} onDrop={e=>{e.preventDefault();dragTo(false);add(Array.from(e.dataTransfer.files));}}>
      <span className="upload-icon"><CloudUpload/></span>
      <b>Kéo thả hoặc <u>chọn tệp tải lên</u></b>
      <small>Ảnh, sơ đồ (JPG, PNG, WEBP) hoặc PDF · Tối đa 10 tệp, 12 MB/tệp</small>
     </button>
     {files.length>0&&<div className="file-list">{files.map((f,i)=><button key={i} onClick={()=>filesTo(files.filter((_,n)=>n!==i))}>{f.name}<X size={12}/></button>)}</div>}
     <div className="tabs">
      {[['text','Nội dung & yêu cầu',AlignLeft],['url','Liên kết website',Link2]].map(([k,label,Icon])=>{
       const I=Icon as typeof Link2;
       return <button key={String(k)} className={tab===k?'active':''} onClick={()=>selectTab(String(k))}><I size={15}/>{String(label)}{(k==='url'?urls:text).trim()&&<i/>}</button>;
      })}
     </div>
     {tab==='text'
      ? <textarea aria-label="Nội dung và yêu cầu" value={text} onChange={e=>write(e.target.value)} placeholder="Dán tư liệu, đề bài, đoạn mã, nội dung cần giải thích hoặc yêu cầu cho video…" rows={4}/>
      : <textarea aria-label="Liên kết nguồn" value={urls} onChange={e=>links(e.target.value)} placeholder="Dán URL tài liệu nguồn hoặc bài viết, mỗi liên kết một dòng…" rows={4}/>}
    </section>

    <section className="panel">
     <div className="sect-title"><span className="icon-tile"><Layers/></span><h2>Kênh đích & giọng đọc</h2></div>
     <label className="topic-field">
      Hồ sơ khách hàng đã lưu
      <select value={skillId} disabled={busy} onChange={e=>{setSkillId(e.target.value);setChannelChoice('custom');setCustomChannelName(customerSkills.find(s=>s.id===e.target.value)?.settings.name||'');setChannelTopic('');setVoice('');}}>
       <option value="">Chưa chọn hồ sơ</option>
       {customerSkills.map(skill=><option key={skill.id} value={skill.id}>{skill.name}</option>)}
      </select>
     </label>
     <div className="topic-field">
      <label htmlFor="content-channel">Kênh của bạn</label>
      <select id="content-channel" value={channelChoice} disabled={busy} onChange={e=>{setChannelChoice(e.target.value);setChannelTopic(e.target.value==='default'?defaultChannelProfile.topic:'');if(e.target.value==='default'){setSkillId('');setVoice('');}}}>
       <option value="default">{defaultChannelProfile.name}</option>
       <option value="custom">Kênh khác…</option>
      </select>
     </div>
     {channelChoice==='custom'&&<label className="topic-field">
      Tên kênh
      <input value={customChannelName} onChange={e=>setCustomChannelName(e.target.value)} maxLength={160} disabled={busy} placeholder="Nhập tên kênh"/>
     </label>}
     <label className="topic-field">
      Chủ đề của kênh (tùy chọn)
      <input value={channelTopic} onChange={e=>setChannelTopic(e.target.value)} maxLength={240} disabled={busy} placeholder="Nội dung người xem sẽ nhận được khi theo dõi"/>
     </label>
     <label className="topic-field">
      Yêu cầu riêng của khách hàng
      <textarea rows={3} maxLength={8000} disabled={busy} value={customerInstructions[instructionKey]||''} onChange={e=>setCustomerInstructions(previous=>({...previous,[instructionKey]:e.target.value}))} placeholder="Đối tượng người xem, mức độ chi tiết, giọng văn, phong cách hình ảnh, nhịp kể hoặc lời kêu gọi hành động…"/>
     </label>
     <h3>Chọn nền tảng đăng tải</h3>
     <div className="channels">
      {(['TikTok','Facebook','Threads'] as const).map((c,i)=>(
       <button key={c} className={channel===c?'selected':''} aria-pressed={channel===c} onClick={()=>channelTo(c)}>
        <b className={'social s'+i}>{['♪','f','@'][i]}</b>{c}
       </button>
      ))}
     </div>
     {format==='video'&&(
      <div className="topic-field">
       <label htmlFor="narration-voice">Giọng thuyết minh tiếng Việt</label>
       <select id="narration-voice" value={voice} onChange={e=>setVoice(e.target.value)}>
        <option value="">{skillId?'Theo hồ sơ khách hàng':'Hải Đăng · mặc định'}</option>
        {voices.map(v=><option key={v.id} value={v.id}>{v.name} — {v.description}</option>)}
       </select>
       <details className="voice-samples">
        <summary>Nghe thử {voices.length} giọng VieNeu</summary>
        <VoiceSamples selected={voice||customerSkills.find(skill=>skill.id===skillId)?.settings?.voice||defaultVoice} onSelect={setVoice}/>
       </details>
      </div>
     )}
    </section>
   </div>

   <aside className="right stack">
    <section className="panel delivery-panel">
     <div className="sect-title"><span className="icon-tile"><Sparkles/></span><h2>{format==='video'?'Video của bạn':'Bài viết của bạn'}</h2><span className="ratio">{format==='video'?'9:16':'4:5'}</span></div>
     <div className="delivery-platform">Dành cho <b>{channel}</b></div>
     <ul className="delivery-list">
      <li><FileText/><span>Nội dung & kịch bản</span><Check/></li>
      <li><Layers/><span>{format==='video'?'Hình ảnh & chuyển động':'Thiết kế hình ảnh'}</span><Check/></li>
      {format==='video'&&<><li><AudioLines/><span>Giọng đọc tiếng Việt</span><Check/></li><li><Music2/><span>Nhạc nền & âm thanh</span><Check/></li></>}
      <li><Download/><span>{format==='video'?'Video MP4':'Hình PNG & nội dung bài viết'}</span><Check/></li>
     </ul>
    </section>
   </aside>
  </div>
 </>;
}
