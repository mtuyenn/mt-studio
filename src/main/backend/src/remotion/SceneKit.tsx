import React from 'react';
import {AbsoluteFill,Img,interpolate,spring,useCurrentFrame,useVideoConfig} from 'remotion';
import type {BackdropSpec} from '../../../../shared/types';
export {Mechanism3D} from './Mechanism3D';
export {TraceGraph,TraceArray,TraceCode,SignalPath} from './TraceDiagram';

/** Snap to a recorded algorithm state on its cue, including when the player seeks backwards. */
export function traceStateAtFrame<T>(steps: readonly {at: number; state: T}[], frame: number): T | undefined {
 let current: T | undefined;
 for (const step of steps) {
  if (step.at > frame) break;
  current = step.state;
 }
 return current;
}
export function Reveal({from=0,frames=16,distance=36,children,style}:{from?:number;frames?:number;distance?:number;children?:React.ReactNode;style?:React.CSSProperties}){
 const f=useCurrentFrame(),{fps}=useVideoConfig();
 return <div style={{...style,opacity:interpolate(f,[from,from+Math.max(1,frames)],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'}),translate:`0 ${distance*(1-spring({frame:Math.max(0,f-from),fps,config:{damping:22}}))}px`}}>{children}</div>;
}
export function Panel({children,style}:{children?:React.ReactNode;style?:React.CSSProperties}){return <div style={{position:'relative',padding:32,borderRadius:16,...style}}>{children}</div>;}
export function Title({children,style}:{children?:React.ReactNode;style?:React.CSSProperties}){return <div style={{fontFamily:'Be Vietnam Pro',fontWeight:700,fontSize:80,lineHeight:1.2,overflowWrap:'anywhere',...style}}>{children}</div>;}
export function Backdrop({spec,api,duration}:{spec:BackdropSpec;api:string;duration:number}){
 const f=useCurrentFrame(),{height}=useVideoConfig();
 return <AbsoluteFill style={{backgroundColor:spec.color,overflow:'hidden',pointerEvents:'none'}}>
  {spec.svg&&<AbsoluteFill style={{opacity:spec.svgOpacity??spec.opacity}} dangerouslySetInnerHTML={{__html:spec.svg}}/>}
  {spec.media&&<Img src={api+spec.media} style={{position:'absolute',left:0,top:-Math.abs(spec.panY),width:'100%',minHeight:height+Math.abs(spec.panY)*2,objectFit:'cover',opacity:spec.opacity,filter:`blur(${spec.blur}px)`,translate:`0 ${interpolate(f,[0,Math.max(1,duration-1)],[0,spec.panY],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}px`}}/>}
 </AbsoluteFill>;
}
