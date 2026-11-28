'use client';
import {useEffect,useMemo,useRef} from 'react';
import {Timeline as Library,type TimelineState as EditorHandle} from '@xzdarcy/react-timeline-editor';
import '@xzdarcy/react-timeline-editor/dist/react-timeline-editor.css';
import {Scissors,ChevronLeft,ChevronRight} from 'lucide-react';
import {duration,tracks,type Clip,type TimelineState,type Track} from '../../../../shared/types';
import {changeClip,move,reorder,splitClip} from '../../../../shared/edit';
export const trackNames={visual:'Ảnh / Clip',text:'Chữ / Phụ đề',voice:'Giọng đọc',music:'Nhạc nền'};
type Props={timeline:TimelineState;change:(v:TimelineState)=>void;selected:string;select:(id:string)=>void;frame:number;seek:(f:number)=>void};
const effects=Object.fromEntries(tracks.map(k=>[k,{id:k,name:trackNames[k]}]));
export default function Timeline({timeline:t,change,selected,select,frame,seek}:Props){
 const control=useRef<EditorHandle>(null),length=duration(t);const track=tracks.find(k=>t.tracks[k].some(c=>c.id===selected)),c=track&&t.tracks[track].find(c=>c.id===selected);
 const rows=useMemo(()=>tracks.flatMap(k=>{
 const lanes:Clip[][]=[[]];for(const c of [...t.tracks[k]].sort((a,b)=>a.start-b.start)){let lane=lanes.find(clips=>!clips.length||clips.at(-1)!.start+clips.at(-1)!.duration<=c.start);if(!lane){lane=[];lanes.push(lane);}lane.push(c);}
 return lanes.map((clips,i)=>({id:k+'-'+i,actions:clips.map(c=>({id:c.id,start:c.start/30,end:(c.start+c.duration)/30,effectId:k,selected:c.id===selected,flexible:true,movable:true}))}));
 }),[t,selected]);
 useEffect(()=>{control.current?.setTime(frame/30);},[frame]);
 function edit(id:string,k:Track,start:number,end:number,mode:'move'|'start'|'end'){const clip=t.tracks[k].find(c=>c.id===id);if(!clip)return;
 const delta=mode==='end'?Math.round(end*30)-clip.start-clip.duration:Math.round(start*30)-clip.start;
 change(changeClip(t,k,id,move(clip,delta,mode)));select(id);}
 const position=(sec:number)=>seek(Math.min(length-1,Math.max(0,Math.round(sec*30))));
 return <section className="panel timeline"><div className="row-between"><h2>Bàn cắt <span className="timeline-name">Timeline</span></h2><small>30 FPS · {(length/30).toFixed(2)} s</small></div><div className="timeline-toolbar"><button className="subtle" disabled={!c||frame<=c.start||frame>=c.start+c.duration} onClick={()=>track&&change(splitClip(t,track,selected,frame))}><Scissors size={14}/>Tách tại con trỏ</button><button aria-label="Đưa clip về trước" disabled={!track} onClick={()=>track&&change(reorder(t,track,selected,-1))}><ChevronLeft size={17}/></button><button aria-label="Đưa clip về sau" disabled={!track} onClick={()=>track&&change(reorder(t,track,selected,1))}><ChevronRight size={17}/></button><label>Frame <input type="number" min={0} max={length-1} aria-label="Frame hiện tại" value={frame} onChange={e=>position(+e.target.value/30)}/></label></div>
 <div className="hf-editor"><div className="hf-labels">{rows.map(r=><div key={r.id} className={'track-key key-'+r.id.split('-')[0]}>{trackNames[r.id.split('-')[0] as Track]}</div>)}</div><Library ref={control} style={{height:48+rows.length*35,width:'100%'}} rowHeight={35} editorData={rows} effects={effects} scale={1} scaleSplitCount={30} scaleWidth={65} minScaleCount={Math.ceil(length/30)+2} startLeft={8} gridSnap
 onClickTimeArea={time=>{position(time);return true;}} onCursorDrag={position} onCursorDragEnd={position}
 onClickAction={(_,p)=>{select(p.action.id);position(p.time);}} onActionMoveStart={p=>select(p.action.id)} onActionMoveEnd={p=>edit(p.action.id,p.action.effectId as Track,p.start,p.end,'move')} onActionResizeEnd={p=>edit(p.action.id,p.action.effectId as Track,p.start,p.end,p.dir==='left'?'start':'end')}
 getActionRender={a=><span className={'hf-action hf-'+a.effectId} data-clip={a.id}>{t.tracks[a.effectId as Track].find(c=>c.id===a.id)?.label}</span>}/></div><small>Kéo thân clip để di chuyển hoặc kéo hai mép để cắt.</small></section>;
}
