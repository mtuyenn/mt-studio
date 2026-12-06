'use client';
import {useEffect,useRef,useState,useImperativeHandle,useCallback} from 'react';
import {Play,Pause,Scan,Volume2,VolumeX} from 'lucide-react';
import {duration,type TimelineState} from '../../../../shared/types';
import {API} from '../lib/api';
export interface PlayerRef{pause():void;seekTo(n:number):void}
type Props={timeline:TimelineState;playerRef?:React.RefObject<PlayerRef|null>;onFrame?:(n:number)=>void;onDrag?:(id:string,x:number,y:number)=>void;onSelect?:(id:string)=>void;onSafe?:boolean};
export default function Preview({timeline,playerRef,onFrame,onDrag,onSelect,onSafe=false}:Props){
 const iframe=useRef<HTMLIFrameElement>(null);const editable=!!onDrag;
 const [canPlay,setCanPlay]=useState(false);
 const [ready,setReady]=useState(0),[safe,setSafe]=useState(onSafe),[zone,setZone]=useState(timeline.channel==='TikTok'?'TikTok':'Reels'),[playing,setPlaying]=useState(false),[muted,mute]=useState(false),[frame,at]=useState(0),[error,setError]=useState('');
 const send=useCallback((kind:string,data:Record<string,unknown>={})=>iframe.current?.contentWindow?.postMessage({studioCommand:true,kind,...data},'*'),[]);
 useImperativeHandle(playerRef,()=>({pause:()=>send('pause'),seekTo:frame=>send('seek',{frame})}),[send]);
 useEffect(()=>{send('update',{timeline,api:window.location.origin,editable});},[timeline,ready,editable,send]);
 useEffect(()=>{const recv=(e:MessageEvent)=>{if(e.source!==iframe.current?.contentWindow||e.origin!=='null'||!e.data?.studio)return;const v=e.data;if(v.kind==='ready'){setCanPlay(false);setReady(n=>n+1);}if(v.kind==='canplay')setCanPlay(true);if(v.kind==='frame'){at(v.frame);setPlaying(v.playing);onFrame?.(v.frame);}if(v.kind==='select')onSelect?.(v.id);if(v.kind==='drag')onDrag?.(v.id,v.x,v.y);if(v.kind==='error')setError(v.message);};window.addEventListener('message',recv);return()=>window.removeEventListener('message',recv);},[onFrame,onDrag,onSelect]);
 const length=duration(timeline);
 return <div className="preview"><div className="viewer-field"><div className="picture" style={{aspectRatio:'1080/'+timeline.height}}><iframe sandbox="allow-scripts" allow="autoplay *" title="Remotion Studio" ref={iframe} src={API+'/studio/player'} style={{border:0,width:'100%',height:'100%',display:'block'}}/>{safe&&<div className={'safe '+(zone==='TikTok'?'tiktok':'reels')}><span>{zone}</span></div>}</div></div>
 {error&&<p className="error" role="alert">{error}</p>}
 {timeline.format==='video'&&<div className="play-row"><button disabled={!canPlay} aria-label={playing?'Tạm dừng':'Phát bản xem trước'} onClick={()=>send(playing?'pause':'play')}>{playing?<Pause size={15}/>:<Play size={15}/>}</button><input aria-label="Vị trí phát" type="range" min={0} max={length-1} value={Math.min(frame,length-1)} onChange={e=>send('seek',{frame:+e.target.value})}/><small>{(frame/30).toFixed(1)} / {(length/30).toFixed(1)} s</small><button aria-label={muted?'Bật tiếng':'Tắt tiếng'} onClick={()=>{send('mute',{muted:!muted});mute(!muted);}}>{muted?<VolumeX size={15}/>:<Volume2 size={15}/>}</button></div>}
 <div className="safe-row"><label><Scan size={16}/><input type="checkbox" checked={safe} onChange={e=>setSafe(e.target.checked)}/> Vùng an toàn</label>{safe&&<select aria-label="Vùng an toàn theo kênh" value={zone} onChange={e=>setZone(e.target.value)}><option>TikTok</option><option>Reels</option></select>}</div></div>;
}
