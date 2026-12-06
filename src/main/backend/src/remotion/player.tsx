import './isolation';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Player,type PlayerRef} from '@remotion/player';
import {StudioComposition,type StudioProps} from './Composition';
import {duration} from '../../../../shared/types';
function StudioPlayer(){
 const [props,setProps]=useState<StudioProps|null>(null);const ref=useRef<PlayerRef>(null);const [resumeFrame,resume]=useState(0);
 useEffect(()=>{const send=(data:unknown)=>parent.postMessage(data,'*');const listener=(e:MessageEvent)=>{if(e.source!==parent||!e.data?.studioCommand)return;const {kind,timeline,api,editable,frame,muted}=e.data;
  if(kind==='update'){resume(Math.min(ref.current?.getCurrentFrame()??0,duration(timeline)-1));setProps({timeline,api,editable});}if(kind==='play')ref.current?.play();if(kind==='pause')ref.current?.pause();if(kind==='seek')ref.current?.seekTo(frame);if(kind==='mute')muted?ref.current?.mute():ref.current?.unmute();};
  addEventListener('message',listener);send({studio:true,kind:'ready'});return()=>removeEventListener('message',listener);
 },[]);
 useEffect(()=>{const player=ref.current;if(!player)return;const frame=({detail}:any)=>parent.postMessage({studio:true,kind:'frame',frame:detail.frame,playing:player.isPlaying()},'*');const error=({detail}:any)=>parent.postMessage({studio:true,kind:'error',message:detail.error?.message||'Không dựng được cảnh'},'*');
 const state=()=>parent.postMessage({studio:true,kind:'frame',frame:player.getCurrentFrame(),playing:player.isPlaying()},'*');
 parent.postMessage({studio:true,kind:'canplay'},'*');
 player.addEventListener('frameupdate',frame);player.addEventListener('play',state);player.addEventListener('pause',state);player.addEventListener('ended',state);player.addEventListener('error',error);return()=>{player.removeEventListener('frameupdate',frame);player.removeEventListener('play',state);player.removeEventListener('pause',state);player.removeEventListener('ended',state);player.removeEventListener('error',error);};},[props]);
 if(!props)return null;
 return <Player key={props.timeline.tracks.visual.map(c=>c.code||c.svg||c.id).join('|')} ref={ref} initialFrame={resumeFrame} component={StudioComposition} inputProps={props} durationInFrames={duration(props.timeline)} compositionWidth={1080} compositionHeight={props.timeline.height} fps={30} controls={false} clickToPlay={props.timeline.format==='video'} style={{width:'100%',height:'100%'}} errorFallback={({error})=><p style={{color:'#ffb7ad',padding:20}}>{error.message}</p>}/>;
}
document.documentElement.style.height='100%';document.body.style.cssText='margin:0;width:100%;height:100%;overflow:hidden';
const root=document.getElementById('root')!;root.style.cssText='width:100%;height:100%';createRoot(root).render(<StudioPlayer/>);
