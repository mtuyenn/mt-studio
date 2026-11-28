import {z} from 'zod';
import {ask} from './agents/cli';
import {sceneInstructions,sound} from './agents/StoryboardAgent';
import {motionDirection} from './agents/motionDirection';
import {compileScene} from './sceneCode';
import {voice} from './voice';
import {audioAsset,soundClips} from './audio';
import {validate} from './validate';
import {QACriticAgent} from './agents/QACriticAgent';
import {duration,type Detail,type TimelineState,type Clip} from '../../../../shared/types';
const patch=z.object({summary:z.string(),caption:z.string().optional(),musicMood:z.enum(['piano','cello','upbeat','none']).optional(),musicVolume:z.number().min(0).max(1).optional(),sceneOrder:z.array(z.string()).optional(),edits:z.array(z.object({scene:z.string(),operation:z.enum(['update','add','remove']).optional(),insertAfter:z.string().optional(),tsx:z.string().optional(),line:z.string().optional(),source:z.number().int().nullable().optional(),durationSeconds:z.number().positive().optional(),background:z.string().optional(),sounds:z.array(sound).optional()}))});
export async function editTimeline(d:Detail,timeline:TimelineState,caption:string,instruction:string,selectedScene?:string){
 const result=await ask(patch,sceneInstructions+'\nBạn đang sửa bản dựng hiện tại theo câu lệnh. Chỉ trả các trường/cảnh cần thay đổi, giữ nguyên ID và các phần không được yêu cầu. Muốn đổi chữ trong đồ họa thì trả tsx hoàn chỉnh riêng cảnh đó. Có thể update/add/remove cảnh; add dùng ID mới và insertAfter (hoặc thêm cuối), sceneOrder chỉ trả khi đổi thứ tự và phải chứa mọi ID còn lại. durationSeconds là độ dài cảnh: muốn ngắn hơn lời đọc thì viết lại line tương ứng, không cắt cụt câu nói. musicMood chỉ trả khi đổi nhạc; caption chỉ trả khi sửa caption. Yêu cầu hiện tại của người dùng được ưu tiên, không tự áp phong cách/thời lượng mẫu.',{instruction,selectedScene,caption,format:d.format,channel:d.channel,skill:d.skill?.instructions||'',facts:d.plan?.facts||[],sources:d.sources.map(s=>({id:s.id,text:s.extracted})),scenes:timeline.tracks.visual.map(c=>({scene:c.scene,tsx:c.tsx,svg:c.svg,narration:timeline.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text||'',start:c.start,duration:c.duration})),reference:await motionDirection()});
 const t=structuredClone(timeline);const touched=new Set<string>();
 for(const edit of result.edits){
  if(touched.has(edit.scene))throw Error('AI trả trùng cảnh chỉnh sửa');touched.add(edit.scene);
  let visual=t.tracks.visual.find(c=>c.scene===edit.scene);
  if(edit.operation==='remove'){
   if(!visual)throw Error('Cảnh không tồn tại');for(const k of ['visual','text','voice','music'] as const)t.tracks[k]=t.tracks[k].filter(c=>c.scene!==edit.scene&&!(c.sfx&&c.start>=visual!.start&&c.start<visual!.start+visual!.duration));continue;
  }
  if(edit.operation==='add'){
   if(visual||!edit.tsx)throw Error('Cảnh thêm mới cần ID riêng và mã Remotion');
   visual={id:crypto.randomUUID(),scene:edit.scene,label:'Cảnh mới',start:duration(t),duration:Math.ceil((edit.durationSeconds||3)*30),offset:0};
   const at=edit.insertAfter?t.tracks.visual.findIndex(c=>c.scene===edit.insertAfter)+1:t.tracks.visual.length;t.tracks.visual.splice(at,0,visual);
  }
  if(!visual)throw Error('AI trả cảnh không tồn tại: '+edit.scene);
  if(edit.tsx!==undefined){visual.code=await compileScene(edit.tsx);visual.tsx=edit.tsx;delete visual.svg;}
  if(edit.background!==undefined)visual.background=edit.background;
  if(edit.source!==undefined){const source=edit.source===null?undefined:d.sources.find(s=>s.id===edit.source);if(edit.source!==null&&!source?.media)throw Error('Ảnh tham chiếu không tồn tại');visual.media=source?.media||undefined;}
  let oldVoice=t.tracks.voice.find(c=>c.scene===edit.scene);
  if(edit.line!==undefined&&edit.line!==(oldVoice?.text||'')){
   t.tracks.voice=t.tracks.voice.filter(c=>c.scene!==edit.scene);
   if(edit.line.trim()){
    const segment=await voice(edit.line,d.brand);oldVoice={id:oldVoice?.id||crypto.randomUUID(),scene:visual.scene,label:'Lời đọc đã chỉnh sửa',start:visual.start,duration:segment.frames,sourceFrames:segment.frames,offset:0,media:segment.media,text:edit.line,spoken:segment.spoken,volume:oldVoice?.volume??1};t.tracks.voice.push(oldVoice);visual.cues=segment.cues;visual.motionFrames=segment.frames;visual.duration=segment.frames+8;
   }else oldVoice=undefined;
   visual.text=edit.line;
  }
  if(edit.durationSeconds!==undefined){const frames=Math.ceil(edit.durationSeconds*30);if(oldVoice&&frames<oldVoice.duration)throw Error('Thời lượng cảnh ngắn hơn lời đọc. Cần rút gọn lời đọc cùng yêu cầu.');visual.duration=frames;}
  if(edit.sounds){t.tracks.music=t.tracks.music.filter(c=>!(c.sfx&&(c.scene===visual!.scene||(c.start>=visual!.start&&c.start<visual!.start+visual!.duration))));t.tracks.music.push(...(await soundClips({line:'',source:null,sounds:edit.sounds},visual.start,visual.duration,visual.cues||[])).map(c=>({...c,scene:visual!.scene})));}
 }
 if(result.sceneOrder){if(result.sceneOrder.length!==t.tracks.visual.length||new Set(result.sceneOrder).size!==t.tracks.visual.length||t.tracks.visual.some(c=>!result.sceneOrder!.includes(c.scene)))throw Error('Thứ tự cảnh không đầy đủ');t.tracks.visual.sort((a,b)=>result.sceneOrder!.indexOf(a.scene)-result.sceneOrder!.indexOf(b.scene));}
 let start=0;
 for(const visual of t.tracks.visual){const oldStart=visual.start;for(const k of ['text','voice','music'] as const)for(const c of t.tracks[k])if(c.scene===visual.scene||(c.sfx&&c.scene==='sfx'&&c.start>=oldStart&&c.start<oldStart+visual.duration)){c.start=start+Math.max(0,c.start-oldStart);if(c.sfx)c.duration=Math.min(c.duration,start+visual.duration-c.start);}
  visual.start=start;start+=visual.duration;
 }
 t.tracks.music=t.tracks.music.filter(c=>c.duration>0);
 for(const c of t.tracks.music.filter(c=>!c.sfx))c.duration=start;
 if(result.musicMood==='none')t.tracks.music=t.tracks.music.filter(c=>c.sfx);
 else if(result.musicMood!==undefined){const a=await audioAsset(result.musicMood);const scores=t.tracks.music.filter(c=>!c.sfx);if(scores.length!==1||scores[0].media!==a.media){t.tracks.music=t.tracks.music.filter(c=>c.sfx);t.tracks.music.unshift({id:crypto.randomUUID(),scene:'score',label:a.title,media:a.media,start:0,duration:start,sourceFrames:a.frames,offset:0,volume:.22});}}
 if(result.musicVolume!==undefined)for(const c of t.tracks.music)if(!c.sfx)c.volume=result.musicVolume;
 const nextCaption=result.caption??caption;
 if(result.edits.some(e=>e.line!==undefined)||result.caption!==undefined){const qa=await QACriticAgent({request:instruction,sources:d.sources.map(s=>({id:s.id,text:s.extracted})),evidence:{facts:d.plan?.facts||[]}}, {captions:{[d.channel]:nextCaption}}, {scenes:t.tracks.visual.map(c=>({line:t.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text||''}))});if(!qa.pass||qa.issues.length)throw Error('Chỉnh sửa còn lỗi dữ kiện: '+qa.issues.map(i=>i.reason).join(' · '));}
 return {summary:result.summary,caption:nextCaption,timeline:validate(t,d)};
}
