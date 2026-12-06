import {changeClip} from './edit';
import type {Clip,TimelineState,Version} from './types';

export interface LayerEditWork {
 status:'queued'|'running'|'done';
 request:{requestId:string;expectedRevision:number;track:'visual'|'text'|'voice';clip:Clip;timeline:TimelineState;caption:string};
 result?:{clipId:string;track:'visual'|'text'|'voice';patch:Partial<Clip>};
}
export const layerEditStatus=(work:LayerEditWork|undefined)=>work?work.request.requestId+':'+work.status:null;
export function layerVoiceRoom(timeline:TimelineState,target:Clip){
 const picture=timeline.tracks.visual.find(c=>c.scene===target.scene&&c.start<=target.start&&target.start<c.start+c.duration);
 const end=Math.max(target.start+target.duration,picture?picture.start+picture.duration:0);
 const next=timeline.tracks.voice.filter(c=>c.id!==target.id&&c.start>=target.start).map(c=>c.start);
 return Math.max(target.duration,Math.min(end,...next)-target.start);
}
const ordered=(_:string,value:unknown):unknown=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value;
export const sameLayerSnapshot=(a:unknown,b:unknown)=>JSON.stringify(a,ordered)===JSON.stringify(b,ordered);
export function layerEditPreview(work:LayerEditWork,revision:number){
 if(work.status!=='done'||!work.result||work.request.expectedRevision!==revision)return;
 const {request,result}=work;
 if(result.track!==request.track||result.clipId!==request.clip.id)return;
 return {timeline:changeClip(request.timeline,result.track,result.clipId,result.patch),caption:request.caption};
}
export function canRestoreLayerEdit(timeline:TimelineState,caption:string,output:Version,work:LayerEditWork){
 return work.request.expectedRevision===output.id&&(
  caption===work.request.caption&&sameLayerSnapshot(timeline,work.request.timeline)||
  caption===output.caption&&sameLayerSnapshot(timeline,output.timeline));
}
