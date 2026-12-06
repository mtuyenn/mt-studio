import {scopedTimelineClips} from './timelineScope';
import {contextName,type AgentContextFiles} from './agents/contextFiles';
import type {TimelineState} from '../../../../shared/types';

/** Narration/index stays visible; existing code is opened only when needed. */
export function timelineContext(timeline:TimelineState,targets?:string[]){
 const packet=scopedTimelineClips(timeline,targets);
 const files=packet.clips.filter(c=>c.tsx||c.svg).map(c=>({name:contextName(c.id),content:JSON.stringify({...c,code:undefined})}));
 const context:AgentContextFiles={files,required:(result:any)=>{
  if((result.edits||[]).some((e:any)=>e.operation!=='add'&&!packet.clips.some(c=>c.scene===e.scene)))throw Error('Agent chọn cảnh không có trong phạm vi mã được giao');
  const visualFields=['tsx','replacements','underlay','backdrop','background','source','sounds','durationSeconds'];
  const scenes=new Set<string>((result.edits||[]).filter((e:any)=>e.operation!=='add'&&(e.operation==='remove'||visualFields.some(key=>e[key]!==undefined))).map((e:any)=>e.scene));
  return packet.clips.filter(c=>scenes.has(c.scene)&&(c.tsx||c.svg)).map(c=>contextName(c.id));
 }};
 return {context,otherSceneContext:packet.context,scenes:packet.clips.map(c=>({scene:c.scene,label:c.label,start:c.start,duration:c.duration,media:c.media,
  narration:timeline.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text||'',codeContext:c.tsx||c.svg?contextName(c.id):undefined,
  ...(!c.tsx&&!c.svg?{backdrop:c.backdrop,cues:c.cues}:{})}))};
}
