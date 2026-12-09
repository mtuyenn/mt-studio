'use client';
import ProjectHistory from './ProjectHistory';
import PublicationPanel from './PublicationPanel';
import LayerEditForm from './LayerEditForm';
import DeleteDraftButton from './DeleteDraftButton';
import JobActivity from './JobActivity';
import ProductionLog from './ProductionLog';
import type {ExportStatus} from '../../../../shared/production';
import {canRestoreLayerEdit,layerEditPreview,layerEditStatus,layerVoiceRoom,sameLayerSnapshot} from '../../../../shared/layerEdit';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import type {PlayerRef} from './Preview';
import {ArrowLeft,Check,Copy,Download,Save,Sliders,AudioLines,MonitorPlay,RefreshCw,Plus,Layers3,Image as Photo,Type,Music2,ShieldCheck,Files,Send,Sparkles,Clapperboard,LoaderCircle} from 'lucide-react';
import {duration,templates,tracks,visualReviewVersion,cutNeedsAttention,requiresNewRequest,type Detail,type DraftStatus,type TimelineState,type Clip,type Track,type Version} from '../../../../shared/types';
import {changeClip,move} from '../../../../shared/edit';
import {request,send,errorText,API} from '../lib/api';
import Preview from './Preview';
import RoughCut from './RoughCut';
import {inks,inkUrl} from '../lib/inks';
import Timeline,{trackNames} from './Timeline';
export default function Editor({id}:{id:string}){
 const route='/drafts/'+id;
 const [scopeCurrent,scope]=useState(false);
 const [progressError,setProgressError]=useState('');
 const [d,data]=useState<Detail|null>(null),[t,setT]=useState<TimelineState|null>(null),[caption,write]=useState(''),[selected,select]=useState(''),[frame,setFrame]=useState(0),[error,report]=useState(''),[notice,notify]=useState(''),[localBusy,work]=useState(false),[voiceText,say]=useState(''),[reading,phonetic]=useState(''),[audio,hear]=useState(''),[instruction,instruct]=useState('');
 const [exportPhase,setExportPhase]=useState<'preparing'|'receiving'|null>(null);
 const [exportInfo,setExportInfo]=useState<ExportStatus|null>(null),[exportElapsed,setExportElapsed]=useState(0),[exportConnection,setExportConnection]=useState('');
 const exportAbort=useRef<AbortController|null>(null);
 useEffect(()=>()=>{exportAbort.current?.abort();},[]);
 const [readyFile,setReadyFile]=useState<{revision:number;url:string;name:string}|null>(null);
 useEffect(()=>()=>{if(readyFile)URL.revokeObjectURL(readyFile.url);},[readyFile]);
 const seen=useRef(0),seenCut=useRef('');const processing=d?.status==='queued'||d?.status==='running';const busy=localBusy||processing;
 const player=useRef<PlayerRef>(null);
 function open(v:Version){seen.current=v.id;setT(structuredClone(v.timeline));write(v.caption);select(v.timeline.tracks.text.find(c=>c.role==='title')?.id||v.timeline.tracks.visual[0]?.id||'');setFrame(0);player.current?.seekTo(0);hear('');}
 useEffect(()=>{
  let live=true;let timer:ReturnType<typeof setTimeout>;let previous:Detail|undefined;
  const poll=async()=>{
   try{
    if(previous&&!['queued','running'].includes(previous.status)){
     const status=await request<DraftStatus>(route+'/status');
     if(!live)return;
     setProgressError('');
     if(status.jobRun===`${previous.state.run||''}:${previous.state.dispatchrun||''}`&&status.revision===(previous.output?.id??null)&&status.approved===!!previous.output?.approved&&status.status===previous.status&&status.layerEdit===layerEditStatus(previous.state.layeredit)&&JSON.stringify(status.published??null)===JSON.stringify(previous.published??null)&&JSON.stringify(status.publishing??null)===JSON.stringify(previous.publishing??null)){timer=setTimeout(poll,5000);return;}
    }
    const x=await request<Detail>(route);if(!live)return;previous=x;setProgressError('');data(x);
    if(cutNeedsAttention(x)&&x.output&&x.state.currentcut?.timeline&&x.state.currentcut.key!==seenCut.current){
     seenCut.current=x.state.currentcut.key;
     open({...x.output,timeline:x.state.currentcut.timeline,caption:x.state.caption??x.plan?.caption??x.output.caption});
    }else if(x.output&&x.output.id!==seen.current)open(x.output);
    timer=setTimeout(poll,x.status==='queued'||x.status==='running'?1500:5000);
   }catch(e){if(live){setProgressError('Không lấy được tiến độ từ Studio: '+(e instanceof Error&&e.name==='TimeoutError'?'kết nối quá 10 giây.':errorText(e))+ ' Đang tự kết nối lại; yêu cầu sửa không được gửi lại.');timer=setTimeout(poll,2500);}}
  };
  void poll();return()=>{live=false;clearTimeout(timer);};
 },[route,d?.status]);

 const v=d?.output,dirty=!!v&&(caption!==v.caption||JSON.stringify(t)!==JSON.stringify(v.timeline));
 const track=t&&tracks.find(k=>t.tracks[k].some(c=>c.id===selected)),clip=track?t?.tracks[track].find(c=>c.id===selected):undefined;
 const appliedLayer=useRef<string|null>(null),layerRequestId=useRef<{key:string;id:string}|null>(null);
 const layerResult=d?.state.layeredit;
 const recoveredLayer=v&&layerResult?layerEditPreview(layerResult,v.id):undefined;
 function restoreLayer(){
  if(!recoveredLayer||!layerResult)return;
  setT(recoveredLayer.timeline);write(recoveredLayer.caption);appliedLayer.current=layerResult.request.requestId;
  if(layerResult.result.track==='voice'&&selected===layerResult.result.clipId){say(layerResult.result.patch.text??layerResult.request.clip.text??'');phonetic(layerResult.result.patch.spoken??layerResult.request.clip.spoken??'');hear('');}
  notify('Đã lấy kết quả sửa lớp được lưu trên máy chủ. Bấm Lưu bản dựng để giữ vào phiên bản.');
 }
 useEffect(()=>{
  if(t&&v&&layerResult&&recoveredLayer&&layerRequestId.current?.id===layerResult.request.requestId&&appliedLayer.current!==layerResult.request.requestId&&caption===layerResult.request.caption&&sameLayerSnapshot(t,layerResult.request.timeline)&&canRestoreLayerEdit(t,caption,v,layerResult))restoreLayer();
 },[t,caption,v,layerResult]);

 const seek=(n:number)=>{player.current?.pause();player.current?.seekTo(n);setFrame(n);};
 function patch(k:Track,id:string,p:Partial<Clip>){setT(prev=>prev?changeClip(prev,k,id,p):prev);notify('');}
 async function perform(fn:()=>Promise<void>){work(true);report('');notify('');try{await fn();}catch(e){report(errorText(e));}finally{work(false);}}
 const stopProduction=()=>perform(async()=>{data(await send<Detail>(route+'/stop',{}));notify('Đã dừng tác vụ. Bản dựng và checkpoint được giữ để tiếp tục.');});
 const deleteControl=d&&!d.published&&!d.publishing?.length?<DeleteDraftButton id={id} title={d.plan?.title||d.output?.caption.split('\n')[0]||d.topic||'Bản nháp'} disabled={localBusy}/>:null;
 const publication=d&&<PublicationPanel draft={d} disabled={busy||dirty} onChanged={()=>{void request<Detail>(route).then(data).catch(e=>report(errorText(e)));}}/>;
 if(v?.finalized)return <section className="panel">
  <Link href="/drafts"><ArrowLeft size={14}/> Video</Link>
  <h1>Bản cũ chỉ còn MP4</h1>
  <p>Dữ liệu biên tập của bản này đã bị thu hồi theo cơ chế lưu trữ trước đây. Cần kiểm tra nguồn gốc để khôi phục khả năng sửa.</p>
  <p>{(v.finalized.frames/v.timeline.fps).toFixed(1)} giây</p>
  <video controls preload="metadata" src={API+'/api'+route+'/export?inline=1'} style={{display:'block',width:'100%',maxWidth:440,maxHeight:'65vh',margin:'16px auto'}}/>
  <div style={{display:'flex',gap:12,flexWrap:'wrap',alignItems:'center'}}>
   {deleteControl}
   <a className="primary" href={API+'/api'+route+'/export'}><Download size={16}/> Tải MP4</a>
   {d?.published?<a href={(d.published as {url:string}).url} target="_blank" rel="noreferrer">Xem bài đã đăng</a>:
    <button className="subtle fit" disabled={localBusy} onClick={()=>document.getElementById('publication')?.scrollIntoView({behavior:'smooth'})}><Send size={16}/> Chọn kênh đăng</button>}
  </div>
  {publication}{d&&<ProjectHistory draft={d} onRestore={x=>{data(x);if(x.output)open(x.output);}}/>}
  <details style={{marginTop:16}}><summary>Caption</summary><p style={{whiteSpace:'pre-wrap'}}>{v.caption}</p></details>
  {notice&&<p role="status">{notice}</p>}{progressError&&<p className="error" role="alert">{progressError}</p>}{error&&<p className="error" role="alert">{error}</p>}
 </section>;
 if(d?.published)return <section className="panel"><Link href="/drafts">Bản nháp</Link><h1>Đã đăng thành công</h1><p>Bản đã đăng được giữ nguyên. Nếu cần thay đổi, hãy tạo bản sửa riêng.</p><a className="primary fit" href={API+'/api'+route+'/export'}>Tải bản thành phẩm</a><a href={(d.published as {url:string}).url} target="_blank" rel="noreferrer">Xem bài đã đăng</a>{publication}</section>;
 if(!d||!t||!v)return <div className="production-view">
  <div className="production-nav"><Link className="back" href="/drafts"><ArrowLeft size={14}/>Bản nháp</Link>{deleteControl}</div>
  <section className="panel job">
   <span className={'production-icon '+(processing?'is-processing':'')}>{processing?<LoaderCircle className="spin"/>:<Clapperboard/>}</span>
   <div className="eyebrow">{d?.channel||'MT STUDIO'}</div>
   <h1>{cutNeedsAttention(d)?'Video chờ bạn xem lại':d?.status==='failed'?'Chưa thể hoàn tất':d?.status==='queued'?'Đã nhận yêu cầu':!d?'Đang mở bản nháp…':d.format==='post'?'Đang tạo bài viết':'Đang tạo video của bạn'}</h1>
   <p className="production-intro">{d?.status==='failed'?'Bạn có thể xem lại kết quả hiện có và tiếp tục xử lý.':!d?'Đang tải nội dung từ Studio.':'Nội dung, hình ảnh và âm thanh đang được chuẩn bị.'}</p>
   <JobActivity draft={d} customerView onStop={stopProduction} stopping={localBusy}/><RoughCut draft={d}/>
   {requiresNewRequest(d)&&<section className="production-recovery" aria-label="Yêu cầu dựng lại"><label htmlFor="review-request">Bạn muốn chỉnh sửa gì?</label><textarea id="review-request" value={instruction} onChange={e=>instruct(e.target.value)} rows={3}/><button className="primary fit" disabled={busy||!instruction.trim()} onClick={()=>perform(async()=>{await send(route+'/regenerate',{designNote:instruction});location.reload();})}>Gửi yêu cầu chỉnh sửa</button></section>}
   {progressError&&<p className="error" role="alert">{progressError}</p>}{error&&<p className="error" role="alert">{error}</p>}
   {d?.status==='failed'&&!requiresNewRequest(d)&&<div className="production-recovery"><p role="alert">Quá trình tạo nội dung đã dừng. Bạn có thể thử tiếp tục từ bước đang làm.</p><button className="primary fit" disabled={busy} onClick={()=>perform(async()=>{await send(route+'/retry',{});location.reload();})}><RefreshCw size={15}/>Thử lại</button></div>}
  </section>
 </div>;
 const save=()=>perform(async()=>{const x=await send<Detail>(route+'/output',{expectedRevision:v.id,caption,timeline:t},'PUT');data(x);open(x.output!);notify('Đã lưu bản dựng. Bấm Tải '+(t.format==='post'?'PNG':'MP4')+' để xuất file theo các thay đổi.');});
 const approve=()=>perform(async()=>{const x=await send<Detail>(route+'/approve',{expectedRevision:v.id});data(x);notify('Đã duyệt phiên bản này để đăng social. Dự án vẫn được giữ để sửa tiếp.');});
 const fileType=t.format==='post'?'PNG':'MP4';
 const download=()=>perform(async()=>{
  setExportPhase('preparing');
  setExportInfo(null);setExportElapsed(0);setExportConnection('');
  const controller=new AbortController();exportAbort.current=controller;
  const started=Date.now();let live=true,timer:ReturnType<typeof setTimeout>|undefined;
  const update=async()=>{
   try{const status=await request<ExportStatus>(route+'/export-status?expectedRevision='+v.id,{signal:controller.signal});if(live){setExportInfo(status);setExportConnection('');}}
   catch{if(live&&!controller.signal.aborted)setExportConnection('Chưa lấy được tiến độ xuất; đang thử kết nối lại.');}
   finally{if(live&&!controller.signal.aborted){setExportElapsed(Math.floor((Date.now()-started)/1000));timer=setTimeout(()=>void update(),1500);}}
  };
  void update();
  try{
   const response=await fetch(API+'/api'+route+'/export?expectedRevision='+v.id,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30*60*1000)])});
   if(!response.ok){
    const body=await response.json().catch(()=>null);
    throw Error(body?.error||'Xuất tệp thất bại (HTTP '+response.status+').');
   }
   setExportPhase('receiving');
   const file={revision:v.id,url:URL.createObjectURL(await response.blob()),name:'studio-'+d.id.slice(0,8)+'.'+fileType.toLowerCase()};
   setReadyFile(file);
   const link=document.createElement('a');
   link.href=file.url;link.download=file.name;
   document.body.appendChild(link);link.click();link.remove();
   notify('Đã chuẩn bị xong tệp '+fileType+'.');
  }catch(e){if(e instanceof Error&&e.name==='TimeoutError')throw Error('Chưa nhận được file sau 30 phút. Bản dựng đã lưu vẫn được giữ; hãy kiểm tra bảng sản xuất rồi tải lại.');throw e;}
  finally{live=false;clearTimeout(timer);controller.abort();if(exportAbort.current===controller)exportAbort.current=null;setExportPhase(null);setExportInfo(null);setExportConnection('');}
 });
 const exportMessage=exportPhase==='receiving'?'Đang chuyển tệp về trình duyệt.':exportInfo?.state==='queued'?'Đang chờ lượt dựng '+fileType+' · vị trí '+exportInfo.position:exportInfo?.state==='rendering'?'Đang dựng '+fileType+' từ bản đã lưu.':exportInfo?.state==='ready'?fileType+' đã dựng xong, đang chuẩn bị tải xuống.':'Đang chuẩn bị xuất '+fileType+'.';
 function pick(id:string){select(id);const c=t?.tracks.voice.find(c=>c.id===id);say(c?.text||'');phonetic(c?.spoken||'');hear('');notify('');}
 async function editSelectedLayer(instruction:string){
  if(!t||!v||!track||!clip||track==='music')return;
  const payload={instruction,expectedRevision:v.id,track,clip,timeline:t,caption,availableFrames:track==='voice'?layerVoiceRoom(t,clip):undefined};
  const key=JSON.stringify(payload);
  if(layerRequestId.current?.key!==key)layerRequestId.current={key,id:crypto.randomUUID()};
  work(true);report('');notify('');
  try{
   data(await send<Detail>(route+'/layer-edit',{...payload,requestId:layerRequestId.current!.id}));
   notify('Đã nhận yêu cầu sửa lớp. Kết quả được lưu trên máy chủ; có thể tải lại trang để xem tiếp.');
  }finally{work(false);}
 }
 const set=(p:Partial<Clip>)=>{if(track)patch(track,selected,p);};
 const imgs=d.sources.filter(s=>s.kind!=='pdf'&&!s.error&&s.media);
 const warns=t.tracks.text.filter(c=>(c.x??0)>.25||(c.y??0)>.84||((c.text?.length||0)*(c.size||50)>6500)).map(c=>c.label+' · '+c.scene+' có thể sát mép. Kiểm tra vùng an toàn.');
 for(const c of t.tracks.visual){const s=imgs.find(x=>x.media===c.media);if(c.fit==='cover'&&s?.analysis?.boxes?.length)warns.push(c.label+' · kiểm tra vùng cắt trên mặt người/nhãn.');}
 const layerIcons={visual:Photo,text:Type,voice:AudioLines,music:Music2};
 return <><header className="nle-head"><div className="nle-title"><Link href="/drafts" className="back"><ArrowLeft size={14}/>Bản nháp</Link><h1>{d.plan?.title||d.title||(t.format==='post'?'Biên tập bài viết':'Biên tập video')}</h1><small>{d.channel} · {d.topic||templates[t.template]} · <span className={v.approved&&!dirty?'approved':'pending'}>{dirty?'Đã chỉnh sửa':v.approved?'Đã duyệt':'Cần duyệt'}</span></small></div><div className="editor-actions">{deleteControl}
 <button className="subtle" disabled={busy||!dirty} onClick={save}><Save size={15}/>Lưu bản dựng</button>{dirty&&<button className="subtle" onClick={()=>open(v)}>Bỏ thay đổi</button>}
 <button className="subtle" disabled={busy||dirty||!!v.approved} onClick={approve}><Check size={15}/>Duyệt</button><button className="subtle" disabled={busy||dirty} onClick={()=>document.getElementById('publication')?.scrollIntoView({behavior:'smooth'})}><Send size={15}/>Chọn kênh đăng</button><button className="primary fit" disabled={busy||dirty} onClick={download}><Download size={15}/>{exportPhase==='preparing'?'Đang chuẩn bị '+fileType+'…':exportPhase==='receiving'?'Đang nhận tệp…':'Tải '+fileType}</button></div>
</header>{recoveredLayer&&appliedLayer.current!==layerResult.request.requestId&&<section className="panel" aria-label="Kết quả sửa lớp đã lưu"><p>Kết quả sửa lớp “{layerResult.request.clip.label}” đã được lưu trên máy chủ.</p><button className="primary fit" disabled={busy} onClick={restoreLayer}>Mở bản sửa đã lưu</button></section>}{publication}<ProjectHistory draft={d} onRestore={x=>{data(x);if(x.output)open(x.output);}}/> {progressError&&<p className="error" role="alert">{progressError}</p>}{error&&<p className="error" role="alert">{error}</p>}{exportPhase&&<p className="feedback" role="status">{exportMessage} {exportElapsed>0&&'Đã chờ '+exportElapsed+' giây. '}Giữ trang mở để nhận file tự động.{exportConnection&&<> {exportConnection}</>}</p>}{notice&&<p className="feedback" role="status">{notice}{!dirty&&!busy&&readyFile?.revision===v.id&&<> <a href={readyFile.url} download={readyFile.name}>Tải lại {fileType}</a></>}</p>}

 {cutNeedsAttention(d)&&<RoughCut draft={d}/>}
 <section className="panel chat-edit" aria-label="Chỉnh sửa bằng câu lệnh"><div className="sect-title"><Sparkles size={18}/><h2>Yêu cầu AI chỉnh sửa</h2>{!processing&&<small>Remotion · sửa trên bản dựng hiện tại</small>}</div><label htmlFor="chat-instruction">Mô tả điều anh muốn thay đổi</label><textarea id="chat-instruction" rows={3} value={instruction} disabled={busy} onChange={e=>instruct(e.target.value)} placeholder="Ví dụ: Cảnh 2 cho tiêu đề xuất hiện từng từ, nền sáng hơn và thêm tiếng pop ở điểm nhấn. Giữ nguyên lời đọc."/>{!processing&&<label className="scene-edit-scope" style={{display:'flex',alignItems:'center',gap:8,fontSize:12}}><input type="checkbox" style={{width:16,height:16,flexShrink:0}} checked={scopeCurrent} disabled={busy||!t.tracks.visual.some(c=>c.scene===clip?.scene)} onChange={e=>scope(e.target.checked)}/>Chỉ sửa cảnh đang chọn{clip?.label?' · '+clip.label:''}</label>}<div className="row-between"><small>{dirty?'AI sẽ nhận cả các thay đổi đang có trên màn hình.':'AI chỉ sửa phần được yêu cầu và tự xem lại khung hình.'}</small><button className="primary fit" disabled={busy||!instruction.trim()} onClick={()=>perform(async()=>{const x=await send<Detail>(route+'/chat-edit',{instruction,expectedRevision:v.id,caption,timeline:t,selectedScene:clip?.scene,targetScenes:scopeCurrent&&clip?.scene?[clip.scene]:undefined});data(x);instruct('');notify('Đã gửi n8n. Tiến độ hiển thị ngay tại đây.');})}><Sparkles size={15}/>{processing?'Đang chỉnh sửa…':'Chỉnh bằng AI'}</button></div><JobActivity draft={d} onStop={stopProduction} stopping={localBusy}/><ProductionLog draft={d}/> {d.status==='failed'&&!requiresNewRequest(d)&&<div><p className="error" role="alert">{d.error}</p><button className="subtle" disabled={localBusy} onClick={()=>perform(async()=>{await send(route+'/retry',{});data(await request<Detail>(route));})}>{d.state.stopreason==='paused'?'Tiếp tục từ bước đã dừng':'Tiếp tục từ bước lỗi'}</button></div>}{requiresNewRequest(d)&&!cutNeedsAttention(d)&&<details><summary>Tác vụ đã dừng · Xem lý do</summary><p>{d.error}</p></details>}{!processing&&!dirty&&d.state.visualreview?.pass&&d.state.visualreview.version===visualReviewVersion&&<p className="feedback">AI đã xem các khung hình mẫu của bản dựng. Anh có thể phát video để kiểm tra toàn bộ chuyển động và âm thanh.</p>}</section>
 <div className="nle"><aside className="layer-column"><section className="panel layer-list"><div className="sect-title"><Layers3/><h2>Lớp trong bản dựng</h2></div>{tracks.map(k=>{const Icon=layerIcons[k];return t.tracks[k].length>0&&<div key={k}><h3>{trackNames[k]}</h3>{t.tracks[k].map(c=><button className={selected===c.id?'current':''} aria-pressed={selected===c.id} key={c.id} onClick={()=>{pick(c.id);seek(c.start)}}><Icon size={14}/><span>{c.label}</span><small>{Math.floor(c.start/30)}s</small></button>)}</div>})}</section>
 <section className="panel source-list"><div className="sect-title"><Files/><h2>Tư liệu gốc</h2></div>{d.sources.map(s=><div key={s.id}>{s.media&&<a href={API+s.media} target="_blank" rel="noreferrer"><Photo size={15}/></a>}<span>{s.label}</span></div>)}</section>
 <details className="panel audit"><summary><ShieldCheck size={15}/> Kiểm duyệt & dữ kiện</summary><section className="panel evidence"><h2>Đối chiếu tư liệu</h2>{d.plan?.warning&&<p>{d.plan.warning}</p>}{[...new Set(warns)].map(x=><p className="warning" key={x}>{x}</p>)}{d.plan?.facts.map((f,i)=><blockquote key={i}>{f.quote}<cite>{d.sources.find(s=>s.id===f.source)?.label}</cite></blockquote>)}{d.sources.map(s=><details key={s.id}><summary>{s.label}{s.error?' · Lỗi nguồn':''}</summary><p>{s.error||s.extracted||'Ảnh gốc'}</p>{s.media&&<a target="_blank" rel="noreferrer" href={API+s.media}>Xem tệp gốc</a>}</details>)}</section></details></aside>
 <div className="nle-stage"><section className="panel preview-panel"><div className="sect-title"><MonitorPlay/><h2>Khung xem trước</h2><span className="ratio">{t.format==='video'?'9:16':'4:5'}</span></div><Preview timeline={t} playerRef={player} onFrame={setFrame} onSelect={pick} onDrag={(id,x,y)=>patch('text',id,{x,y})}/><small>Kéo trực tiếp lớp chữ để đổi vị trí.</small></section></div><aside className="properties"><section className="panel"><div className="sect-title"><Sliders/><h2>Thuộc tính lớp</h2></div><div className="form-grid">{track==='visual'&&!clip?.tsx&&<label>Chất liệu nền<select value={clip?.canvasTheme||'dark-grid'} onChange={e=>set({canvasTheme:e.target.value as Clip['canvasTheme']})}><option value="dark-grid">Lưới tối (Dark Grid)</option><option value="light-grid">Giấy ô ly sáng (Light Grid)</option><option value="dark-concrete">Đá nhám tối (Dark Concrete)</option><option value="light-paper">Giấy sáng (Light Paper)</option><option value="custom">Màu tự chọn</option></select></label>}{!clip?.tsx&&<label>Màu nền / chủ đạo<input type="color" value={track==='visual'&&clip?.background?clip.background:t.color} onChange={e=>track==='visual'&&clip?.svg?set({background:e.target.value}):setT({...t,color:e.target.value})}/></label>}</div><label>Lớp đang chọn<select aria-label="Lớp đang chọn" value={selected} onChange={e=>{pick(e.target.value);const c=tracks.flatMap(k=>t.tracks[k]).find(c=>c.id===e.target.value);if(c)seek(c.start);}}>{tracks.map(k=><optgroup key={k} label={trackNames[k]}>{t.tracks[k].map(c=><option key={c.id} value={c.id}>{c.label} · {c.scene}</option>)}</optgroup>)}</select></label>
 {clip&&track&&track!=='music'&&<LayerEditForm key={v.id+':'+clip.id} track={track} busy={busy} apply={editSelectedLayer}/>}
 {clip&&track&&<div className="inspector">{track==='text'&&<><label>Nội dung lớp<input value={clip.text||''} onChange={e=>set({text:e.target.value})}/></label>{(!clip.media||clip.media.startsWith('/media/templates/pro-ink-'))&&<label>Màu chữ<select value={clip.media||''} onChange={e=>set({media:e.target.value||undefined})}><option value="">Theo mẫu dựng</option>{inks.map(([hex,label])=><option key={hex} value={inkUrl(hex)}>{label}</option>)}</select></label>}<div className="form-grid"><label>Cỡ chữ<input type="number" value={clip.size||55} min={12} max={220} onChange={e=>set({size:Math.max(12,Math.min(220,+e.target.value))})}/></label>{(['x','y'] as const).map(k=><label key={k}>Vị trí {k.toUpperCase()}<input type="range" min="0" max="1" step=".005" value={clip[k]??0} onChange={e=>set({[k]:+e.target.value})}/></label>)}</div></>}
 {track==='visual'&&!clip.tsx&&<><label>Ảnh tư liệu<select value={clip.media||''} onChange={e=>set({media:e.target.value||undefined})}><option value="">Nền đồ họa</option>{imgs.map(s=><option key={s.id} value={s.media!}>{s.label}</option>)}{clip.media&&!imgs.some(s=>s.media===clip.media)&&<option value={clip.media}>Ảnh thay thế</option>}</select></label><label>Thay bằng ảnh khác<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)perform(async()=>{const body=new FormData();body.set('file',f);const a=await request<{media:string}>('/asset',{method:'POST',body});set({media:a.media});});}}/></label><label>Vùng cắt<select value={clip.fit} onChange={e=>set({fit:e.target.value as Clip['fit']})}><option value="contain">Giữ toàn ảnh</option><option value="cover">Lấp đầy khung</option></select></label><div className="form-grid">{(['focalX','focalY'] as const).map((k,i)=><label key={k}>Điểm nét {i?'dọc':'ngang'}<input type="range" min="0" max="1" step=".01" value={clip[k]??.5} onChange={e=>set({[k]:+e.target.value})}/></label>)}</div></>}
 {(track==='voice'||track==='music')&&<label>Âm lượng<input type="range" min="0" max={track==='music'?.35:1} step=".01" value={clip.volume} onChange={e=>set({volume:+e.target.value})}/></label>}
 {track==='voice'&&<><label>Lời đọc và phụ đề<input value={voiceText} onChange={e=>{say(e.target.value);phonetic('');}}/></label><label>Cách đọc riêng<input value={reading} placeholder="Áp dụng từ điển thương hiệu" onChange={e=>phonetic(e.target.value)}/></label><button className="subtle" disabled={busy||!voiceText.trim()} onClick={()=>perform(async()=>{const a=await send<{timeline:TimelineState;media:string}>(route+'/voice',{timeline:t,id:selected,text:voiceText,spoken:reading});setT(a.timeline);hear(a.media);notify('Đã cập nhật lời đọc và thời lượng. Lưu bản dựng để giữ thay đổi.');})}><AudioLines size={16}/>Tạo lại và nghe thử</button><audio controls key={audio||clip.media} autoPlay={!!audio} src={API+(audio||clip.media)}/></>}
 {t.format==='video'&&<div className="form-grid"><label>Bắt đầu (frame)<input type="number" value={clip.start} min={0} onChange={e=>set({start:Math.max(0,Math.floor(+e.target.value))})}/></label><label>Thời lượng (frame)<input type="number" value={clip.duration} min={1} onChange={e=>set(move(clip,Math.floor(+e.target.value)-clip.duration,'end'))}/></label></div>}
 </div>}
 <button className="subtle" onClick={()=>{const c:Clip={id:crypto.randomUUID(),scene:clip?.scene||'layer',label:'Lớp chữ',role:'title',text:'Nội dung mới',start:frame,duration:Math.max(1,duration(t)-frame),offset:0,x:.08,y:.4,size:55};setT({...t,tracks:{...t.tracks,text:[...t.tracks.text,c]}});pick(c.id);}}><Plus size={15}/>Thêm lớp chữ</button></section><section className="panel"><div className="sect-title"><h2>Caption {d.channel}</h2><button className="subtle ml-auto" disabled={!v.approved||dirty} onClick={()=>perform(async()=>{await navigator.clipboard.writeText(caption);notify('Đã sao chép caption.');})}><Copy size={14}/>Sao chép</button></div><textarea aria-label="Caption" rows={5} value={caption} onChange={e=>write(e.target.value)}/></section>
</aside></div> {t.format==='video'&&<Timeline timeline={t} change={setT} selected={selected} select={pick} frame={frame} seek={seek}/>}
</>;
}
