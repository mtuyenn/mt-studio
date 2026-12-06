import React from 'react';

type NodePosition = {id:string; x:number; y:number};
type Edge = [string,string,number];
type TraceStep = {commands:[number,string,unknown[]][]};
const paper='#112a3b', ink='#eaf5ef', mint='#70ebba', amber='#ffc575';

/** Undirected weighted graph. Coordinates are stable in a 920 x 610 drawing. */
export function TraceGraph({nodes,edges,steps,step,tracer=1,route=[],progress=1}:{
 nodes:NodePosition[];edges:Edge[];steps:TraceStep[];step:number;tracer?:number;route?:string[];progress?:number;
}){
 const positions=new Map(nodes.map(n=>[n.id,n]));
 const visited=new Set<string>();
 let active='',parent='';
 for(const beat of steps.slice(0,Math.max(0,step+1))){
  for(const [id,method,args] of beat.commands){
   if(id!==tracer)continue;
   if(method==='reset'){visited.clear();active='';parent='';}
   if(method==='visit'){active=String(args[0]);parent=String(args[1]??'');visited.add(active);}
  }
 }
 const fraction=Math.max(0,Math.min(1,progress));
 return <svg viewBox="0 0 920 610" style={{display:'block',width:'100%',overflow:'visible'}} role="img" aria-label="Đồ thị có trọng số">
  {edges.map(([a,b,weight])=>{
   const start=positions.get(a),end=positions.get(b);
   if(!start||!end)throw Error('TraceGraph edge references an unknown node');
   const routeIndex=route.findIndex((id,i)=>i+1<route.length&&((id===a&&route[i+1]===b)||(id===b&&route[i+1]===a)));
   const selected=routeIndex>=0 || !route.length&&((parent===a&&active===b)||(parent===b&&active===a));
   const reverse=routeIndex>=0?route[routeIndex]===b:parent===b;
   const [from,to]=reverse?[end,start]:[start,end];
   const extent=routeIndex>=0?Math.max(0,Math.min(1,fraction*(route.length-1)-routeIndex)):fraction;
   const x=(start.x+end.x)/2,y=(start.y+end.y)/2;
   return <g key={a+'-'+b}>
    <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="#617f8c" strokeWidth="8" strokeLinecap="round"/>
    {selected&&<line x1={from.x} y1={from.y} x2={to.x} y2={to.y} pathLength="1" strokeDasharray={extent+' 2'} stroke={mint} strokeWidth="13" strokeLinecap="round"/>}
    <rect x={x-36} y={y-32} width="72" height="64" rx="16" fill={paper}/>
    <text x={x} y={y+17} textAnchor="middle" fontSize="48" fontWeight="700" fill={ink}>{weight}</text>
   </g>;
  })}
  {nodes.map(({id,x,y})=>{
   const current=id===active, marked=route.includes(id)||visited.has(id);
   return <g key={id} transform={`translate(${x} ${y})`}>
    {current&&<circle r="62" fill="none" stroke={amber} strokeWidth="3"/>}
    <circle r="46" fill={current?amber:marked?mint:paper} stroke={current?amber:marked?mint:'#86a8ae'} strokeWidth="5"/>
    <text textAnchor="middle" y="19" fill={current||marked?paper:ink} fontSize="52" fontWeight="750">{id}</text>
   </g>;
  })}
 </svg>;
}

/** Replay a 1D tracer from the beginning so scrubbing always restores the same cells. */
export function TraceArray({steps,step,tracer=1}:{steps:TraceStep[];step:number;tracer?:number}){
 let values:unknown[]=[];
 const selected=new Set<number>(),patched=new Set<number>();
 for(const beat of steps.slice(0,Math.max(0,step+1)))for(const [id,method,args] of beat.commands){
  if(id!==tracer)continue;
  const start=Number(args[0]),end=Number(args[1]??start);
  if(method==='set'||method==='reset'){values=method==='set'&&Array.isArray(args[0])?[...args[0]]:[];selected.clear();patched.clear();}
  if(method==='patch'&&start>=0&&start<values.length){if(args.length>1)values[start]=args[1];patched.add(start);}
  if(method==='depatch')patched.delete(start);
  if(method==='select'||method==='deselect')for(let i=Math.max(0,start);i<=Math.min(end,values.length-1);i++){
   if(method==='select')selected.add(i);else selected.delete(i);
  }
 }
 return <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>{values.map((value,i)=>{
  const color=patched.has(i)?amber:selected.has(i)?mint:ink;
  return <div key={i} style={{padding:'12px 20px',border:'3px solid '+color,borderRadius:14,background:paper,color,fontSize:54,fontWeight:700}}>{String(value)}</div>;
 })}</div>;
}

/** Display a short source excerpt with the line number recorded at this step. */
export function TraceCode({lines,firstLine=1,activeLine}:{lines:string[];firstLine?:number;activeLine?:number}){
 return <pre style={{margin:0,background:paper,color:ink,fontFamily:'monospace',fontSize:44,lineHeight:1.48,whiteSpace:'pre-wrap'}}>
  {lines.map((line,index)=><div key={index} style={{padding:'2px 18px',background:activeLine===index+firstLine?'#235747':undefined,borderLeft:'6px solid '+(activeLine===index+firstLine?mint:'transparent')}}>{line||' '}</div>)}
 </pre>;
}

/** Short travelling highlight for an SVG path. Layer it over the permanent connection. */
export function SignalPath({d,progress,color='#70ebba',width=8,span=.18}:{
 d:string;progress:number;color?:string;width?:number;span?:number;
}){
 // Motion Canvas easeInOutCubic and Manim Community ShowPassingFlash._get_bounds.
 // Upstream notices are included in docs/licenses and THIRD_PARTY_NOTICES.txt.
 const t=Math.min(1,Math.max(0,progress));
 const eased=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
 const length=Math.min(1,Math.max(0,span));
 const head=eased*(1+length);
 const start=Math.max(0,head-length);
 const visible=Math.min(head,1)-start;
 if(visible<=0||t>=1)return null;
 return <path d={d} fill="none" pathLength={1} stroke={color} strokeWidth={width}
  strokeLinecap="round" strokeDasharray={visible+' 2'} strokeDashoffset={-start}/>;
}
