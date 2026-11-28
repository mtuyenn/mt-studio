import type {TimelineState,Track,Clip} from './types';
export function changeClip(t:TimelineState,k:Track,id:string,patch:Partial<Clip>):TimelineState{
 return {...t,tracks:{...t.tracks,[k]:t.tracks[k].map(c=>c.id===id?{...c,...patch}:c)}};
}
export function splitClip(t:TimelineState,k:Track,id:string,at:number):TimelineState{
 const next=t.tracks[k].flatMap(c=>{
 if(c.id!==id||at<=c.start||at>=c.start+c.duration)return [c];
 const left=at-c.start;
 return [{...c,duration:left},{...c,id:crypto.randomUUID(),start:at,offset:c.offset+left,duration:c.duration-left}];
 });return {...t,tracks:{...t.tracks,[k]:next}};
}
export function move(c:Clip,delta:number,mode:'start'|'end'|'move'):Partial<Clip>{
 if(mode==='move')return {start:Math.max(0,c.start+delta)};
 if(mode==='start'){
 const d=Math.min(c.duration-1,Math.max(-Math.min(c.start,c.offset),delta));return {start:c.start+d,offset:c.offset+d,duration:c.duration-d};
 }
 return {duration:Math.max(1,Math.min((c.sourceFrames??18000)-c.offset,c.duration+delta))};
}
export function reorder(t:TimelineState,k:Track,id:string,dir:number){
 const ordered=[...t.tracks[k]].sort((a,b)=>a.start-b.start);const i=ordered.findIndex(c=>c.id===id),neighbor=ordered[i+dir];if(i<0||!neighbor)return t;
 const [first,second]=dir<0?[neighbor,ordered[i]]:[ordered[i],neighbor];
 const gap=Math.max(0,second.start-first.start-first.duration);
 const changed=changeClip(changeClip(t,k,second.id,{start:first.start}),k,first.id,{start:first.start+second.duration+gap});
 return {...changed,tracks:{...changed.tracks,[k]:[...changed.tracks[k]].sort((a,b)=>a.start-b.start)}};
}
