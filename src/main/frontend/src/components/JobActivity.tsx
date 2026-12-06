'use client';
import {useEffect,useState} from 'react';
import {Check,LoaderCircle} from 'lucide-react';
import type {Detail} from '../../../../shared/types';

const generation=[['evidence','Đọc nguồn'],['creative','Kịch bản'],['qa','Đối chiếu dữ kiện'],['art','Dựng cảnh'],['media','Phối âm'],['visual','Kiểm tra bản cắt'],['render','Xuất file']];
const editing=[['edit','Chỉnh sửa'],['visual','Kiểm tra bản cắt'],['render','Xuất file']];
const descriptions:Record<string,string>={evidence:'Đang đọc nguồn',creative:'Đang lên kịch bản',qa:'Đang đối chiếu dữ kiện',art:'Đang dựng cảnh',media:'Đang phối âm',visual:'Đang kiểm tra bản cắt',render:'Đang xuất file',edit:'Đang chỉnh sửa'};
// The current workflow emits task labels instead of the older state.phase.
const workflowStages:Record<string,string>=Object.fromEntries(([
 ['evidence',['Chuẩn bị renderer','Agent đọc một nguồn','Lưu dữ kiện']],
 ['creative',['Liệt kê video mẫu','Agent phân tích một video mẫu','Agent đạo diễn','QA ý tưởng','Agent sửa ý tưởng nền','Agent sửa kịch bản','Lưu kịch bản']],
 ['qa',['Agent QA dữ kiện','Agent sửa dữ kiện','Duyệt dữ kiện']],
 ['art',['Agent dựng một cảnh','Agent sửa mã cảnh','Agent QA chữ cảnh','Agent sửa chữ cảnh','Ghép mã cảnh']],
 ['media',['Lắp giọng nhạc SFX']],
 ['edit',['AI sửa riêng lớp','Agent đề xuất chỉnh sửa','Agent sửa một ảnh','Thu kết quả sửa ảnh','QA cảnh chỉnh sửa','Sửa chữ cảnh chỉnh sửa','Lắp bản chỉnh sửa','QA dữ kiện bản chỉnh sửa']],
 ['visual',['Agent vá bản đã chỉnh sửa','Agent vá một ảnh theo QA','Thu ảnh vá QA','Agent vá caption bản sửa','QA chữ bản vá chỉnh sửa','Sửa chữ bản vá chỉnh sửa','Lắp bản vá chỉnh sửa','Agent QA bản dựng','Agent đề xuất vá runtime','QA nội dung bản vá runtime','Áp dụng bản vá runtime','Lưu vòng sửa QA','QA lại checkpoint được giữ','Đánh giá đề xuất được giữ','Lưu checkpoint phục hồi','Loại đề xuất không còn phù hợp','Agent đạo diễn vòng sửa','Agent sửa caption','QA dữ kiện đề xuất sửa','Agent sửa dữ kiện đề xuất','QA nhịp đề xuất','Agent sửa nhịp đề xuất','Agent vá một cảnh','QA chữ cảnh vá','Agent sửa chữ cảnh vá','Lắp bản vá','Lưu vòng sửa ảnh']],
 ['render',['Xuất MP4 hoặc PNG']],
] satisfies [string,string[]][]).flatMap(([stage,labels])=>labels.map(label=>[label,stage])));
const legacyStages:Record<string,string>={
 'Đọc và xác nhận tư liệu':'evidence','Viết nội dung và đạo diễn hình ảnh':'creative',
 'Kiểm tra dữ kiện trước khi dựng':'qa','Dựng từng cảnh Remotion':'art','Tạo giọng, nhạc và SFX':'media',
 'Chỉnh sửa theo yêu cầu':'edit','Xem khung hình thực tế':'visual','Xuất video Remotion':'render',
};

export default function JobActivity({draft,customerView=false,onStop,stopping=false}:{draft:Detail|null;customerView?:boolean;onStop?:()=>Promise<void>;stopping?:boolean}){
 const [now,setNow]=useState(0);
 const running=draft?.status==='running',queued=draft?.status==='queued';
 useEffect(()=>{
  if(!running&&!queued)return;
  const timer=setInterval(()=>setNow(Date.now()),1000);
  return()=>clearInterval(timer);
 },[running,queued]);
 if(!draft||(!running&&!queued))return null;

 const phase=draft.state.phase;
 const active=draft.state.activity;
 const layer=['queued','running'].includes(draft.state.layeredit?.status);
 const steps=layer?[['edit','Sửa riêng lớp']]:draft.state.request?editing:generation;
 const recentStage=draft.events.findLast(event=>event.agent==='n8n');
 const recentLabel=recentStage?.message.split(' · ')[0]||'';
 const taskItems=Object.values(draft.state.taskactivity||{}) as {task:string;label:string;sceneId?:string;round?:number;status:string;started:number;finished?:number}[];
 const tasks=taskItems.filter(task=>task.status==='running').sort((a,b)=>b.started-a.started);
 const current=tasks[0];
 const phaseId=layer?'edit':phase?.id||legacyStages[current?.label||recentLabel]||workflowStages[current?.label||recentLabel]||(draft.state.request?'edit':undefined);
 const index=steps.findIndex(([id])=>id===phaseId);
 const phaseLabel=steps[index]?.[1];
 const stageStarted=current?.started||Date.parse(recentStage?.created||'')||0;
 const working=running&&active?.status==='running'&&active.started>=stageStarted;
 const lastSignal=Math.max(Number(draft.state.heartbeat)||0,Number(draft.state.dispatched)||0,
  Number(active?.started)||0,Number(active?.finished)||0,Date.parse(draft.events.at(-1)?.created||'')||0);
 const age=lastSignal&&now?Math.max(0,Math.floor((now-lastSignal)/1000)):null;
 const late=running&&age!==null&&age>=45;
 const label=queued?draft.stage:working?active.label:current?.label||draft.stage;
 const started=working?active.started:current?.started||stageStarted||phase?.started;
 const elapsed=started&&now?Math.max(0,Math.floor((now-started)/1000)):null;
 const progress=Math.max(0,Math.min(100,Number(draft.progress)||0));
 const sceneName=(sceneId:string)=>draft.state.timeline?.tracks.visual.find((clip:{scene:string})=>clip.scene===sceneId)?.label||draft.output?.timeline.tracks.visual.find(clip=>clip.scene===sceneId)?.label||sceneId;
 const scopeNames=(draft.state.request?.targetScenes||[]).map(sceneName);
 const round=current?.round||draft.state.repairs?.rounds?.at(-1)?.number;
 const editTargets=(draft.state.editwork?.proposal?.edits||[]).filter((edit:{tsx?:string;replacements?:unknown;underlay?:unknown})=>edit.tsx!==undefined||edit.replacements||edit.underlay).length;
 const passed=Object.entries(draft.state).filter(([key,value])=>/^editunit0/.test(key)&&value?.audit?.pass).length;
 const detail=layer?'Lớp đang sửa: '+draft.state.layeredit.request.clip.label:phaseId==='visual'&&round?'Vòng kiểm tra và sửa '+round:phaseId==='edit'&&editTargets?'Kiểm tra chữ và dữ kiện: '+passed+'/'+editTargets+' cảnh đạt':undefined;

 if(!customerView)return <div className="job-live" aria-label="Tiến độ xử lý">
  <ol className="job-steps" aria-label="Các giai đoạn">
   {steps.map(([id,title],i)=><li key={id} aria-current={i===index&&!queued?'step':undefined} data-state={i<index?'completed':i===index&&!queued?'active':'waiting'}>{title}</li>)}
  </ol>
  <div className="job-live-detail">
   <p role="status"><strong>{late?'Tác vụ chưa có cập nhật mới':label}</strong>{working&&!late&&active.activeCount>1&&<span> · {active.activeCount} tác vụ đang chạy</span>}<span className="job-percent">Mốc công đoạn {progress}%</span></p>
   {late&&<small>Bước cuối ghi nhận: {label}<br/></small>}
   {detail&&<small>{detail}<br/></small>}
   {scopeNames.length>0&&<small>Giới hạn cảnh: {scopeNames.join(', ')}<br/></small>}
   {tasks.length>0&&<ul aria-label="Tác vụ đang chạy">{tasks.map((task,i)=><li key={i}>{task.label}{task.sceneId?' · '+sceneName(task.sceneId):''}{now?' · '+Math.max(0,Math.floor((now-task.started)/1000))+' giây':''}</li>)}</ul>}
   <small>{elapsed!==null?`${elapsed} giây${phaseLabel&&working?' trong tác vụ này':''}`:''}{elapsed!==null&&running?' · ':''}
   {late?`Tín hiệu gần nhất ${age} giây trước`:running?(age===null?'Đang chờ tín hiệu backend':`Backend có tín hiệu ${age} giây trước`):'Sẽ tự chạy khi đến lượt'}</small>
  </div>
  <progress aria-label="Tiến độ toàn bộ" max={100} value={draft.progress}/>
  {onStop&&<button type="button" className="subtle" disabled={stopping} onClick={()=>void onStop()}>{stopping?'Đang dừng…':'Dừng và giữ bản đang sửa'}</button>}
 </div>;

 const customerPhase=phase?.id||workflowStages[recentStage?.message.split(' · ')[0]||'']||phaseId;
 const customerIndex=steps.findIndex(([id])=>id===customerPhase);
 const customerLabel=queued?'Yêu cầu đã vào hàng chờ':working?active.label:current?.label||draft.stage||descriptions[customerPhase]||'Đang chuẩn bị nội dung';
 const lastUpdate=Math.max(Number(active?.started)||0,Date.parse(draft.events.at(-1)?.created||'')||0,lastSignal);
 const needsMoreTime=running&&now&&lastUpdate&&now-lastUpdate>=120000;
 return <div className="job-live customer-progress" aria-label="Tiến độ xử lý">
  <ol className="job-steps" aria-label="Các giai đoạn">
   {steps.map(([id,title],i)=><li key={id} aria-current={i===customerIndex&&!queued?'step':undefined} data-state={i<customerIndex?'completed':i===customerIndex&&!queued?'active':'waiting'}><span className="job-step-number">{i<customerIndex?<Check size={13}/>:String(i+1).padStart(2,'0')}</span>{title}</li>)}
  </ol>
  <div className="job-live-detail">
   <p role="status"><LoaderCircle size={16} className="spin"/><strong>{customerLabel}</strong><span className="job-percent">{progress}%</span></p>
   <small>{needsMoreTime?'Bước này đang cần thêm thời gian. Tiến độ sẽ tự cập nhật.':queued?'Video sẽ được xử lý khi đến lượt.':'Bạn có thể quay lại xem tiến độ trong Bản nháp.'}</small>
  </div>
  <progress aria-label="Tiến độ toàn bộ" max={100} value={progress}/>
  {onStop&&<button type="button" className="subtle" disabled={stopping} onClick={()=>void onStop()}>{stopping?'Đang dừng…':'Dừng và giữ bản đang sửa'}</button>}
 </div>;
}
