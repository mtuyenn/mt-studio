import type {TimelineState} from '../../../../shared/types';
import type {TimelineEdit} from './chatEdit';
import {Problem} from '../config/db';
export class EditScopeError extends Problem {constructor(message:string){super(409,message);this.name='EditScopeError';}}

export function checkTargetScenes(timeline:TimelineState,targets?:string[]){
 if(targets&&(new Set(targets).size!==targets.length||targets.some(id=>timeline.tracks.visual.filter(c=>c.scene===id).length!==1)))throw new Problem(400,'Cảnh giới hạn không tồn tại, bị trùng hoặc đã tách thành nhiều clip. Với clip đã tách, dùng sửa riêng lớp.');
}
export function scopedTimelineClips(timeline:TimelineState,targets?:string[]){
 checkTargetScenes(timeline,targets);
 return {
  clips:timeline.tracks.visual.filter(c=>!targets||targets.includes(c.scene)),
  context:targets?timeline.tracks.visual.filter(c=>!targets.includes(c.scene)).map(c=>({scene:c.scene,label:c.label,start:c.start,duration:c.duration,narration:timeline.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text||''})):undefined,
 };
}
export function assertTimelineScope(edit:TimelineEdit,targets?:string[]){
 if(!targets)return;
 if(edit.caption!==undefined||edit.sceneOrder||edit.musicMood!==undefined||edit.musicVolume!==undefined||edit.edits.some(e=>!targets.includes(e.scene)||e.operation&&e.operation!=='update'))throw new EditScopeError('Đề xuất vượt phạm vi cảnh đã chọn. Bản dựng được giữ nguyên.');
}
