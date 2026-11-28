import {replaceVoice} from './video';
import {appendChannelOutro,channelOutroScene} from './channelOutro';
import {fingerprint,sourceImages} from './artifacts';
import {editReviewFrames,evidenceFileIdentity,focusPictures} from './reviewEvidence';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {z} from 'zod';
import {ask} from './agents/cli';
import {agentSkill} from './agents/agentSkills';
import {sceneInstructions,sound} from './agents/StoryboardAgent';
import {motionDirection} from './agents/motionDirection';
import {compileScene,insertUnderlay,patchScene} from './sceneCode';
import {voice} from './voice';
import {audioAsset,soundClips} from './audio';
import {validate,clipBackground} from './validate';
import {backdropSchema} from './agents/StoryboardAgent';
import {checkSceneContent} from './sceneContent';
import {validateArtAssets} from './creative';
import {QACriticAgent} from './agents/QACriticAgent';
import {duration,type Detail,type TimelineState,type Clip} from '../../../../shared/types';
const patch=z.object({summary:z.string(),caption:z.string().optional(),musicMood:z.enum(['piano','cello','upbeat','none']).optional(),musicVolume:z.number().min(0).max(1).optional(),sceneOrder:z.array(z.string()).optional(),edits:z.array(z.object({scene:z.string(),operation:z.enum(['update','add','remove']).optional(),insertAfter:z.string().optional(),tsx:z.string().optional(),underlay:z.object({before:z.string().min(1),jsx:z.string().min(1)}).describe('Insert one JSX layer before a unique existing foreground JSX child or comment. Supply its exact opening text as before.').optional(),replacements:z.array(z.object({search:z.string().min(1),replace:z.string()})).min(1).optional(),line:z.string().optional(),source:z.number().int().nullable().optional(),durationSeconds:z.number().positive().optional(),backdrop:backdropSchema.optional(),background:z.string().optional(),sounds:z.array(sound).optional()}))});
export type TimelineEdit=import('zod').infer<typeof patch>;
export async function requestTimelineEdit(d:Detail,timeline:TimelineState,caption:string,instruction:string,selectedScene?:string,evidence?:unknown,images?:string[]){
 const file=d.export_path;
 const reference=d.output?.timeline;
 const frames=editReviewFrames(instruction,timeline,timeline);
 const selected=timeline.tracks.visual.find(c=>c.scene===selectedScene);
 if(!frames.length&&selected)frames.push(selected.start+Math.floor(selected.duration/2));
 let dir:string|undefined;
 try{
  let photos=images||[];
  let referencePhotos:{photoIndex:number;scene:string;frame:number}[]=[];
  if(file&&reference&&frames.length&&timeline.format==='video'&&fingerprint(reference)===fingerprint(timeline)){
   // Only attribute pixels to this timeline when its saved export is intact.
   const receipt=await readFile(file+'.json','utf8').then(raw=>JSON.parse(raw)).catch(()=>null);
   if(receipt?.hash&&await evidenceFileIdentity(file).catch(()=>null)===receipt.hash){
    dir=await mkdtemp(path.join(tmpdir(),'studio-edit-reference-'));
    const samples=await focusPictures(timeline,file,dir,frames,[]);
    referencePhotos=samples.map((s,i)=>({photoIndex:photos.length+i,scene:s.scene,frame:s.frame}));
    photos=[...photos,...samples.map(s=>s.file)];
   }
  }
  return await ask(patch,await agentSkill('direction')+'\n'+await agentSkill('scene')+'\n'+sceneInstructions+'\n'+await motionDirection()+'\nBạn đang sửa bản dựng hiện tại theo câu lệnh. Chỉ trả các trường/cảnh cần thay đổi, giữ nguyên ID và các phần không được yêu cầu. Đổi nhỏ trong mã (màu, chữ, vị trí, mốc chuyển động) thì ưu tiên replacements [{search,replace}]: mỗi search phải chép đúng một đoạn duy nhất từ tsx hiện tại; chỉ trả đoạn thay đổi, không chép lại cả cảnh. Đổi toàn bộ thiết kế thì trả tsx hoàn chỉnh riêng cảnh đó. Không trả đồng thời tsx và replacements. Có thể update/add/remove cảnh; add dùng ID mới và insertAfter (hoặc thêm cuối), sceneOrder chỉ trả khi đổi thứ tự và phải chứa mọi ID còn lại. durationSeconds là độ dài cảnh: muốn ngắn hơn lời đọc thì viết lại line tương ứng, không cắt cụt câu nói. musicMood chỉ trả khi đổi nhạc; caption chỉ trả khi sửa caption. Yêu cầu hiện tại của người dùng được ưu tiên, không tự áp phong cách/thời lượng mẫu.',{instruction,evidence,referencePhotos,selectedScene,caption,format:d.format,channelProfile:d.channelProfile,channel:d.channel,skill:d.skill?.instructions||'',facts:d.plan?.facts||[],sources:d.sources.map(s=>({id:s.id,text:s.extracted})),scenes:timeline.tracks.visual.map(c=>({scene:c.scene,tsx:c.tsx,backdrop:c.backdrop,svg:c.svg,narration:timeline.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text||'',media:c.media,cues:c.cues,start:c.start,duration:c.duration}))},photos);
 }finally{if(dir)await rm(dir,{recursive:true,force:true});}
}
export async function applyTimelineEdit(d:Detail,timeline:TimelineState,caption:string,result:TimelineEdit,instruction:string){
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
  if(edit.tsx!==undefined&&(edit.replacements||edit.underlay))throw Error('Chỉ dùng một cách sửa mã cho mỗi cảnh');
  if((edit.replacements||edit.underlay)&&!visual.tsx)throw Error('Cảnh chưa có mã TSX để sửa từng đoạn');
  let nextTsx=edit.replacements?patchScene(visual.tsx!,edit.replacements):edit.tsx;
  if(edit.underlay)nextTsx=insertUnderlay(nextTsx??visual.tsx!,edit.underlay.before,edit.underlay.jsx);
  if(nextTsx!==undefined){visual.code=await compileScene(nextTsx);visual.tsx=nextTsx;delete visual.svg;}
  if(edit.backdrop!==undefined){validateArtAssets(d,[{line:'',source:null,backdrop:edit.backdrop}]);visual.backdrop=edit.backdrop;}
  if(edit.background!==undefined)visual.background=clipBackground(edit.background,visual.background||t.color);
  if(edit.source!==undefined){const source=edit.source===null?undefined:d.sources.find(s=>s.id===edit.source);if(edit.source!==null&&!source?.media)throw Error('Ảnh tham chiếu không tồn tại');visual.media=source?.media||undefined;}
  let oldVoice=t.tracks.voice.find(c=>c.scene===edit.scene);
  if(edit.line!==undefined&&edit.line!==(oldVoice?.text||'')){
   if(edit.line.trim()){
    const segment=await voice(edit.line,d.brand);if(oldVoice)replaceVoice(t,oldVoice.id,edit.line,segment);t.tracks.voice=t.tracks.voice.filter(c=>c.scene!==edit.scene);oldVoice={id:oldVoice?.id||crypto.randomUUID(),scene:visual.scene,label:'Lời đọc đã chỉnh sửa',start:visual.start,duration:segment.frames,sourceFrames:segment.frames,offset:0,media:segment.media,text:edit.line,spoken:segment.spoken,volume:oldVoice?.volume??1};t.tracks.voice.push(oldVoice);visual.cues=segment.cues;visual.motionFrames=segment.frames;visual.speechFrames=segment.frames;visual.duration=segment.frames+8;
   }else {t.tracks.voice=t.tracks.voice.filter(c=>c.scene!==edit.scene);oldVoice=undefined;visual.cues=[];visual.speechFrames=0;}
   visual.text=edit.line;
  }
  if(edit.durationSeconds!==undefined){const frames=Math.ceil(edit.durationSeconds*30);if(oldVoice&&frames<oldVoice.duration)throw Error('Thời lượng cảnh ngắn hơn lời đọc. Cần rút gọn lời đọc cùng yêu cầu.');visual.duration=frames;}
  if(edit.sounds){visual.sounds=edit.sounds;t.tracks.music=t.tracks.music.filter(c=>!(c.sfx&&(c.scene===visual!.scene||(c.start>=visual!.start&&c.start<visual!.start+visual!.duration))));t.tracks.music.push(...(await soundClips({line:'',source:null,sounds:edit.sounds},visual.start,visual.duration,visual.cues||[])).map(c=>({...c,scene:visual!.scene})));}
 }
 if(result.sceneOrder){if(result.sceneOrder.length!==t.tracks.visual.length||new Set(result.sceneOrder).size!==t.tracks.visual.length||t.tracks.visual.some(c=>!result.sceneOrder!.includes(c.scene)))throw Error('Thứ tự cảnh không đầy đủ');t.tracks.visual.sort((a,b)=>result.sceneOrder!.indexOf(a.scene)-result.sceneOrder!.indexOf(b.scene));}
 const oldVisuals=timeline.tracks.visual;
 const timingChanged=t.tracks.visual.length!==oldVisuals.length||t.tracks.visual.some((clip,i)=>clip.id!==oldVisuals[i]?.id||clip.duration!==oldVisuals[i].duration||clip.start!==oldVisuals[i].start);
 let start=0;
 if(timingChanged){
  for(const visual of t.tracks.visual){
   const oldStart=visual.start;
   for(const k of ['text','voice','music'] as const)for(const c of t.tracks[k]){
    if(c.scene===visual.scene||(c.sfx&&c.scene==='sfx'&&c.start>=oldStart&&c.start<oldStart+visual.duration)){
     c.start=start+Math.max(0,c.start-oldStart);
     if(c.sfx)c.duration=Math.min(c.duration,start+visual.duration-c.start);
    }
   }
   visual.start=start;
   start+=visual.duration;
  }
  t.tracks.music=t.tracks.music.filter(c=>c.duration>0);
  for(const c of t.tracks.music.filter(c=>!c.sfx))c.duration=start;
 }else start=duration(t);
 if(result.musicMood==='none')t.tracks.music=t.tracks.music.filter(c=>c.sfx);
 else if(result.musicMood!==undefined){const a=await audioAsset(result.musicMood);const scores=t.tracks.music.filter(c=>!c.sfx);if(scores.length!==1||scores[0].media!==a.media){t.tracks.music=t.tracks.music.filter(c=>c.sfx);t.tracks.music.unshift({id:crypto.randomUUID(),scene:'score',label:a.title,media:a.media,start:0,duration:start,sourceFrames:a.frames,offset:0,volume:.22});}}
 if(result.musicVolume!==undefined)for(const c of t.tracks.music)if(!c.sfx)c.volume=result.musicVolume;
 const outro=d.channelProfile?.outro;
 if(outro&&(timingChanged||touched.has(channelOutroScene)||
    !t.tracks.visual.some(c=>c.scene===channelOutroScene&&c.media===outro.media)||
    !t.tracks.voice.some(c=>c.scene===channelOutroScene&&c.text===outro.narration)||
    (outro.audio&&!t.tracks.music.some(c=>c.scene===channelOutroScene&&c.media===outro.audio))))await appendChannelOutro(t,d.channelProfile,d.brand);
 const nextCaption=result.caption??caption;
 for(const e of result.edits.filter(e=>e.tsx!==undefined||e.replacements||e.underlay)){const c=t.tracks.visual.find(c=>c.scene===e.scene);if(!c)continue;const original=d.plan?.scenes.find(s=>s.sceneId===c.scene);const audit=await checkSceneContent({...original,line:t.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text||'',source:null,tsx:c.tsx},d.plan?.facts||[]);if(!audit.pass)throw Error('Cảnh chỉnh sửa thêm nội dung chưa duyệt: '+audit.issues.join(' · '));}
 if(result.edits.some(e=>e.line!==undefined)||result.caption!==undefined){const qa=await QACriticAgent({request:instruction,format:d.format,channelProfile:d.channelProfile,sources:d.sources,evidence:{facts:d.plan?.facts||[]}}, {captions:{[d.channel]:nextCaption}}, {scenes:t.tracks.visual.filter(c=>!(outro&&c.scene===channelOutroScene)).map(c=>({line:t.tracks.voice.find(v=>v.scene===c.scene)?.text||c.text||''}))},await sourceImages(d.sources));if(!qa.pass||qa.issues.length)throw Error('Chỉnh sửa còn lỗi dữ kiện: '+qa.issues.map(i=>i.reason).join(' · '));}
 return {summary:result.summary,caption:nextCaption,timeline:validate(t,d)};
}

export async function editTimeline(d:Detail,timeline:TimelineState,caption:string,instruction:string,selectedScene?:string){
 return applyTimelineEdit(d,timeline,caption,await requestTimelineEdit(d,timeline,caption,instruction,selectedScene),instruction);
}
