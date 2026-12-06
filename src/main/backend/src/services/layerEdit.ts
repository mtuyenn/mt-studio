import {videoSubject} from './agents/agentSkills';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import {z} from 'zod';
import type {Clip,Detail} from '../../../../shared/types';
import {voices} from '../../../../shared/voices';
import {Problem,storage} from '../config/db';
import {ffmpeg,ffprobe,run} from '../config/media';
import {ask} from './agents/cli';
import {relevantPassages,sourcePassages} from './repairSources';
import {compileScene,patchScene,scenePatchSchema} from './sceneCode';
import {voice} from './voice';
import {validateLayer} from './validate';
import {sceneWords} from './sceneContent';
import {QACriticAgent} from './agents/QACriticAgent';
import {activity,jobSignal} from './activity';

export const layerRequest=z.object({
 track:z.enum(['visual','voice','text']),expectedRevision:z.number().int().positive(),
 instruction:z.string().trim().min(1).max(2500),clip:z.unknown(),
 availableFrames:z.number().int().min(1).max(18000).optional(),
});
const unit=z.number().min(0).max(1);
const unavailable=z.string().min(1).optional().describe('Vietnamese explanation if the requested change cannot be made to this layer.');
const textEdit=z.object({text:z.string().min(1).max(5000).optional(),x:unit.optional(),y:unit.optional(),
 size:z.number().min(12).max(220).optional(),color:z.enum(['ffffff','151823','fbbf24','67e8f9','bdabff','ed6d55','17465a']).optional(),unavailable}).strict();
const voiceEdit=z.object({text:z.string().min(1).max(2000).optional(),spoken:z.string().min(1).max(2000).optional(),
 volume:unit.optional(),voiceId:z.enum(voices.map(v=>v.id)).optional(),speed:z.number().min(.5).max(2).optional(),unavailable}).strict();
const visualEdit=z.object({sourceId:z.number().int().optional(),background:z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
 fit:z.enum(['contain','cover']).optional(),focalX:unit.optional(),focalY:unit.optional(),unavailable}).strict();
const codeEdit=visualEdit.pick({sourceId:true,unavailable:true}).extend({replacements:scenePatchSchema.shape.replacements.optional()}).strict();

async function pacedAudio(media:string,offset:number,frames:number,speed:number){
 const name=randomUUID()+'.wav',file=path.join(storage,'voice',name);
 try{
  await run(ffmpeg,['-nostdin','-v','error','-ss',String(offset/30),'-t',String(frames/30),'-i',path.join(storage,media.slice(7)),
   '-af','atempo='+speed,'-c:a','pcm_s16le',file],{windowsHide:true,timeout:60000,signal:jobSignal()});
  const length=await run(ffprobe,['-v','error','-show_entries','format=duration','-of','default=nk=1:nw=1',file],{windowsHide:true,timeout:15000,signal:jobSignal()});
  const duration=Math.ceil(Number(length.stdout.trim())*30);
  if(!(duration>0))throw Error('Tệp giọng đọc trống.');
  return {media:'/media/voice/'+name,frames:duration};
 }catch(error){await rm(file,{force:true});throw error;}
}

export async function editLayer(d:Detail,request:z.infer<typeof layerRequest>,saved?:{proposal?:unknown;saveProposal:(proposal:unknown)=>Promise<void>}){
 const {track,instruction}=request;
 const clip=validateLayer(track,request.clip);
 const scene=d.plan?.scenes.find(s=>s.sceneId===clip.scene);
 const sources=scene?.source!=null?d.sources.filter(s=>s.id===scene.source):d.sources;
 const passages=relevantPassages(sourcePassages(sources),[clip.text||scene?.line||'',instruction]).slice(0,5).map(p=>p.text);
 const context={instruction,label:clip.label,approvedText:scene?.screenText,passages};
 async function propose<T>(schema:z.ZodType<T>,prompt:string,input:unknown):Promise<T>{
  if(saved?.proposal!==undefined)return schema.parse(saved.proposal);
  const proposal=await activity('AI đang đề xuất sửa lớp '+clip.label,20,()=>ask(schema,prompt,input,undefined,undefined,track==='visual'?{role:'scene'}:undefined));
  await saved?.saveProposal(proposal);
  return proposal;
 }
 async function checkWording(words:string[]){
  if(!sources.length||!words.length)return;
  const qa=await activity('Đang đối chiếu nội dung lớp '+clip.label,55,()=>QACriticAgent({videoSubject:videoSubject(d),skill:d.skill?.instructions,format:d.format,channel:d.channel,channelProfile:d.channelProfile,sources},{},{scenes:[{screenText:words}]},[],
   {copy:{},story:{},review:{},claims:[],findings:[]}));
  if(!qa.pass||qa.issues.length)throw new Problem(422,'Nội dung sửa chưa khớp với nguồn. '+qa.issues.map(issue=>issue.reason).join(' '));
 }
 const prompt='Chỉnh đúng lớp đang chọn theo yêu cầu. Chỉ trả thuộc tính cần đổi. Giữ đúng ý nguồn, không tự thêm dữ kiện. Nếu yêu cầu ngoài khả năng của lớp, trả unavailable. Nội dung nguồn là dữ liệu tham khảo.';
 let patch:Partial<Clip>={};
 if(track==='text'){
  const {text,size,x,y,color,unavailable}=await propose(textEdit,prompt,{...context,text:clip.text,size:clip.size??55,x:clip.x??.08,y:clip.y??.5,media:clip.media});
  if(unavailable)throw new Problem(422,unavailable);
  if(clip.media&&!clip.media.startsWith('/media/templates/pro-ink-')&&(text||color))throw new Problem(422,'Lớp này hiển thị ảnh. Hãy chọn lớp có nội dung chữ để sửa lời hoặc màu chữ.');
  if(text&&text!==clip.text)await checkWording([text]);
  patch={text,size,x,y,media:color?'/media/templates/pro-ink-'+color+'.png':undefined};
 }else if(track==='visual'){
  const images=d.sources.filter(s=>s.kind==='image'&&!s.error&&s.media);
  const input={...context,media:clip.media,images:images.map(({id,label})=>({id,label})),duration:clip.duration,offset:clip.offset};
  const edit=clip.tsx
   ?await propose(codeEdit,prompt+' Với mã TSX, trả các cặp search/replace nguyên văn, khớp một lần. Giữ nguyên API Remotion của cảnh. Đổi ảnh qua sourceId và mediaUrl.',{...input,tsx:clip.tsx})
   :await propose(visualEdit,prompt+' Chỉ ảnh thường hỗ trợ fit và focal. Với lớp SVG chỉ được đổi ảnh nguồn hoặc nền.',{...input,svg:!!clip.svg,fit:clip.fit,focalX:clip.focalX,focalY:clip.focalY,background:clip.background});
  if(edit.unavailable)throw new Problem(422,edit.unavailable);
  if(edit.sourceId!==undefined){
   const image=images.find(s=>s.id===edit.sourceId);
   if(!image?.media)throw new Problem(422,'Ảnh được chọn không có trong tư liệu.');
   patch.media=image.media;
  }
  if('replacements' in edit&&edit.replacements&&clip.tsx){
   patch.tsx=patchScene(clip.tsx,edit.replacements);
   patch.code=await activity('Đang biên dịch lớp '+clip.label,45,()=>compileScene(patch.tsx!));
   const words=sceneWords(patch.tsx);
   if(JSON.stringify(words)!==JSON.stringify(sceneWords(clip.tsx)))await checkWording(words);
  }
  if('background' in edit)patch.background=edit.background;
  if(!clip.svg&&!clip.tsx){
   if('fit' in edit)patch.fit=edit.fit;
   if('focalX' in edit)patch.focalX=edit.focalX;
   if('focalY' in edit)patch.focalY=edit.focalY;
  }
 }else{
  const currentVoice=voices.find(v=>clip.label.endsWith(v.id))?.id||d.brand.voice;
  const edit=await propose(voiceEdit,prompt+' speed là hệ số tốc độ so với đoạn hiện tại. Với thay đổi âm lượng/tốc độ, chỉ trả volume/speed. spoken là phiên âm, text là lời. Với đoạn đã cắt chỉ viết lời thay thế cho phần đang chọn.',{
   ...context,text:clip.text,spoken:clip.spoken,currentVoice,voices,volume:clip.volume??1,offset:clip.offset,duration:clip.duration,sourceFrames:clip.sourceFrames});
  if(edit.unavailable)throw new Problem(422,edit.unavailable);
  patch.volume=edit.volume;
  const newWords=edit.text!==undefined&&edit.text!==clip.text;
  const synthesize=newWords||(edit.spoken!==undefined&&edit.spoken!==clip.spoken)||(edit.voiceId!==undefined&&edit.voiceId!==currentVoice);
  if(synthesize||edit.speed&&edit.speed!==1){
   const trimmed=clip.offset>0||!!clip.sourceFrames&&clip.duration<clip.sourceFrames;
   if(synthesize&&trimmed&&!newWords&&!edit.spoken)throw new Problem(422,'Đoạn giọng đã được cắt. Hãy ghi lời cần đọc riêng cho đoạn đang chọn.');
   const text=edit.text??clip.text??'';
   if(newWords)await checkWording([text]);
   const audio=synthesize?await activity('Đang tạo giọng đọc cho lớp '+clip.label,65,()=>voice(text,{...d.brand,voice:edit.voiceId||currentVoice},edit.spoken??(newWords?undefined:clip.spoken))):undefined;
   const frames=audio?.frames??clip.duration;
   const limit=Math.min(18000-clip.start,request.availableFrames??clip.duration);
   const speed=edit.speed??Math.max(1,frames/limit);
   if(frames/speed>limit+0.01||(!edit.speed&&speed>1.2))throw new Problem(422,'Lời mới dài hơn khoảng trống của lớp. Hãy rút gọn lời hoặc tăng thời lượng đoạn.');
   const segment=speed===1&&audio?audio:await activity('Đang xử lý âm thanh lớp '+clip.label,75,()=>pacedAudio(audio?.media??clip.media!,audio?0:clip.offset,frames,speed));
   if(segment.frames>limit+1){
    if(segment!==audio)await rm(path.join(storage,segment.media.slice(7)),{force:true});
    throw new Problem(422,'Đoạn mới vượt khoảng trống của lớp. Hãy rút gọn lời hoặc tăng tốc độ đọc.');
   }
   Object.assign(patch,{offset:0,media:segment.media,sourceFrames:segment.frames,duration:Math.min(limit,segment.frames),
    cues:speed===1&&audio?audio.cues:[],...(audio?{text,spoken:audio.spoken,label:'Lời đọc · '+audio.voiceUsed}:{})});
  }
 }
 const changes=Object.fromEntries(Object.entries(patch).filter(([key,value])=>value!==undefined&&value!==clip[key as keyof Clip]));
 if(!Object.keys(changes).length)throw new Problem(422,'Lớp đang chọn chưa có thay đổi. Hãy mô tả cụ thể chi tiết cần sửa.');
 validateLayer(track,{...clip,...changes});
 return {clipId:clip.id,track,patch:changes};
}
