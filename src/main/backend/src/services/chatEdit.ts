import {sourcePassages,relevantPassages} from './repairSources';
import {conditionGroups} from './fidelity';
import {assertTimelineScope} from './timelineScope';
import {timelineContext} from './timelineContext';
import {replaceVoice} from './video';
import {appendChannelOutro,channelOutroScene} from './channelOutro';
import {fingerprint,sourceImages} from './artifacts';
import {editReviewFrames,evidenceFileIdentity,focusPictures} from './reviewEvidence';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {z} from 'zod';
import {ask} from './agents/cli';
import {agentSkill,videoSubject} from './agents/agentSkills';
import {sceneInstructions,sound} from './agents/StoryboardAgent';
import {motionDirection} from './agents/motionDirection';
import {compileScene,insertUnderlay,patchScene,scenePatchSchema} from './sceneCode';
import {imageSceneExcerpts} from './imageEditExcerpts';
import {voice,pronounce} from './voice';
import {activity} from './activity';
import {speechTokens,spokenRomanHeadings} from '../../../../shared/narration';
import {audioAsset,soundClips} from './audio';
import {validate,clipBackground} from './validate';
import {backdropSchema} from './agents/StoryboardAgent';
import {checkSceneContent,contentKey,sceneContentContext} from './sceneContent';
import {correctSceneText} from './sceneCorrection';
import {validateArtAssets} from './creative';
import {QACriticAgent} from './agents/QACriticAgent';
import {duration,type Detail,type TimelineState,type Clip} from '../../../../shared/types';
const patch=z.object({summary:z.string(),caption:z.string().optional(),musicMood:z.enum(['piano','cello','upbeat','none']).optional(),musicVolume:z.number().min(0).max(1).optional(),sceneOrder:z.array(z.string()).optional(),edits:z.array(z.object({scene:z.string(),operation:z.enum(['update','add','remove']).optional(),insertAfter:z.string().optional(),tsx:z.string().optional(),underlay:z.object({before:z.string().min(1),jsx:z.string().min(1)}).describe('Insert one JSX layer before a unique existing foreground JSX child or comment. Supply its exact opening text as before.').optional(),replacements:z.array(z.object({search:z.string().min(1),replace:z.string()})).min(1).optional(),line:z.string().optional(),source:z.number().int().nullable().optional(),durationSeconds:z.number().positive().optional(),backdrop:backdropSchema.optional(),background:z.string().optional(),sounds:z.array(sound).optional()}))});
export type TimelineEdit=import('zod').infer<typeof patch>;
export function sceneRepairSchema(ids:string[],allowCaption=false){
 const edit=patch.shape.edits.element.omit({insertAfter:true}).extend({scene:z.enum(ids as [string,...string[]]),operation:z.literal('update').optional()}).strict();
 const schema=z.object({summary:z.string(),edits:ids.length?z.array(edit).min(1):z.array(edit).length(0)}).strict();
 return allowCaption?schema.extend({caption:z.string()}):schema;
}

export async function requestSceneRepair(d:Detail,t:TimelineState,ids:string[],findings:unknown,instruction:string,images:string[]){
 const scenes=t.tracks.visual.flatMap((clip,index)=>ids.includes(clip.scene)?[{
  number:index+1,scene:clip.scene,tsx:clip.tsx,svg:clip.svg,backdrop:clip.backdrop,background:clip.background,
  media:clip.media,start:clip.start,duration:clip.duration,cues:clip.cues,
  narration:t.tracks.voice.find(voice=>voice.scene===clip.scene)?.text??clip.text,
  approvedScreenText:d.plan?.scenes.find(scene=>scene.sceneId===clip.scene)?.screenText,
 }]:[]);
 const words=scenes.flatMap(s=>[s.narration||'',...s.approvedScreenText||[]]);
 const sources=relevantPassages(sourcePassages(d.sources),[...words,JSON.stringify(findings)],d.state.review?.coverage?.filter((c:any)=>words.includes(c.claim)));
 return ask(sceneRepairSchema(ids),await agentSkill('scene',videoSubject(d))+'\nRepair the listed QA findings on the supplied edited scenes. Keep the original edit intent. Return only necessary changes. For existing TSX use small unique exact search/replace pairs. Preserve unrelated artwork, narration, timing and audio.'+(videoSubject(d)==='algorithm'?' Derive diagram labels, tables and queues from the same trace state at each semantic update. Staggered reveals must not leave stale numeric values in updated rows. Infinity means no known finite cost; never use it as a placeholder while revealing an already computed finite result.':''),
  {instruction,findings,scenes,sources},images,undefined,{effort:'high',role:'scene'});
}
export type TimelineEditWork={input:string;proposal?:TimelineEdit;imageProposals?:TimelineEdit['edits'];scenes:Record<string,{input:string;tsx:string}>};
type EditCheckpoint={work:TimelineEditWork;save:()=>Promise<unknown>};

export async function requestImageSceneEdit(d:Detail,timeline:TimelineState,sceneId:string,instruction:string,findings?:unknown){
 const clip=timeline.tracks.visual.find(c=>c.scene===sceneId);
 const source=d.sources.find(s=>!s.error&&(s.media===clip?.media||s.analysis?.pages?.some(p=>p.media===clip?.media)));
 if(!clip?.tsx||!clip.media||!source)throw Error('Không tìm thấy ảnh gốc của cảnh '+sceneId);
 const approved=d.plan?.scenes.find(s=>s.sceneId===sceneId);
 const images=await sourceImages(source.media===clip.media?[source]:[{...source,kind:'image',media:clip.media}]);
 if(!images.length)throw Error('Không đọc được ảnh gốc của cảnh '+sceneId);
 const excerpts=imageSceneExcerpts(clip.tsx);
 const prompt=[
  'Sửa đúng lớp ảnh hoặc màn hình trong TSX của cảnh này, dùng ảnh nguồn đính kèm để nhìn trực tiếp.',
  'Khi ảnh cắt quá nhỏ, dựng lại phần minh họa ở đúng kích thước khung bằng JSX/CSS hoặc SVG vector, với chữ hướng dẫn đọc được ở chiều rộng video 360px. Không phóng ảnh raster lên thay cho dựng lại, kể cả qua filter sharpening, và không đặt ảnh mờ dưới lớp minh họa như nội dung thao tác chính.',
  'Dùng màu, biểu tượng, cấu trúc và thao tác xác minh được từ nguồn. Chỉ dùng câu chữ đã duyệt cho cảnh; phần chi tiết không đọc rõ dùng hình khối trung tính hoặc bỏ qua. Không bịa dữ liệu, nút, nhãn, menu, số hay thông tin cá nhân. Chỉ minh họa những gì người xem cần nhận ra để thực hiện thao tác.',
  'Giữ nguyên khung, góc máy, hoạt ảnh, vị trí của các lớp ngoài ảnh, chuyển cảnh và mốc thời gian. Không sửa lời đọc, caption, nhạc hoặc cảnh khác.',
  'Trả các cặp search/replace nhỏ. Mỗi search lấy nguyên văn và xuất hiện đúng một lần trong bản TSX đang có. Thay riêng phần hiển thị ảnh, không viết lại cả scene. Các thay đổi có thể dùng SVG/JSX nội tuyến và các biến sẵn có.',
  excerpts?'Mỗi code trong excerpts là một đoạn nguyên văn độc lập; không ghép các đoạn rời thành search. Chỉ vá điểm hiển thị ảnh hoặc thêm helper cục bộ từ vị trí có sẵn. Không dọn import hay biến không dùng trong phần mã còn lại.':'',
 ].join('\n');
 const result=await activity('Đang dựng lại ảnh trong cảnh '+sceneId,33,()=>ask(scenePatchSchema,prompt,
  {imageSceneEdit:true,scene:sceneId,instruction,findings,source:{label:source.label,boxes:source.analysis?.boxes},
   approved:{screenText:approved?.screenText||[],line:timeline.tracks.voice.find(v=>v.scene===sceneId)?.text||clip.text||''},
   ...(excerpts?{excerpts}:{tsx:clip.tsx})},images,undefined,{effort:'high',role:'scene'}));
 if(excerpts&&result.replacements.some(({search})=>!excerpts.some(part=>part.code.includes(search))))
  throw Error('AI trả điểm sửa ngoài các đoạn ảnh của cảnh '+sceneId);
 // Validate exact patch anchors before recording the one-scene proposal.
 await compileScene(patchScene(clip.tsx,result.replacements));
 return {scene:sceneId,replacements:result.replacements};
}

export async function requestTimelineEdit(d:Detail,timeline:TimelineState,caption:string,instruction:string,selectedScene?:string,evidence?:unknown,images?:string[]){
 const targets=d.state.request?.targetScenes as string[]|undefined;
 const packet=timelineContext(timeline,targets);
 const retained=d.state.request?.reference;
 const file=retained?.file||d.export_path;
 const reference=retained?d.state.request.timeline:d.output?.timeline;
 const frames=editReviewFrames(instruction,timeline,timeline);
 const selected=timeline.tracks.visual.find(c=>c.scene===selectedScene);
 if(!frames.length&&selected)frames.push(selected.start+Math.floor(selected.duration/2));
 let dir:string|undefined;
 try{
  let photos=images||[];
  let referencePhotos:{photoIndex:number;scene:string;frame:number}[]=[];
  if(file&&reference&&frames.length&&timeline.format==='video'&&fingerprint(reference)===fingerprint(timeline)){
   // Only attribute pixels to this timeline when its saved export is intact.
   const receipt=retained||await readFile(file+'.json','utf8').then(raw=>JSON.parse(raw)).catch(()=>null);
   if(receipt?.hash&&await evidenceFileIdentity(file).catch(()=>null)===receipt.hash){
    dir=await mkdtemp(path.join(tmpdir(),'studio-edit-reference-'));
    const samples=await focusPictures(timeline,file,dir,frames,[]);
    referencePhotos=samples.map((s,i)=>({photoIndex:photos.length+i,scene:s.scene,frame:s.frame}));
    photos=[...photos,...samples.map(s=>s.file)];
   }
  }
  const result=await ask<TimelineEdit>(targets?sceneRepairSchema(targets):patch,await agentSkill('direction',videoSubject(d))+'\n'+await agentSkill('scene',videoSubject(d))+'\n'+sceneInstructions+'\n'+await motionDirection()+'\nBạn đang sửa bản dựng hiện tại theo câu lệnh. Mỗi codeContext trỏ tới tệp JSON chứa TSX/SVG/cues của cảnh; mở mã theo nhu cầu từ danh mục tệp ngữ cảnh, không yêu cầu mã các cảnh giữ nguyên. Đọc đầy đủ mã của cảnh trước khi sửa mã đó. Chỉ trả các trường/cảnh cần thay đổi, giữ nguyên ID và các phần không được yêu cầu. Khi yêu cầu chỉ đổi hình ảnh, độ nét, bố cục hoặc chuyển động, giữ nguyên câu chữ trong cảnh, kể cả nhãn mô phỏng trên màn hình điện thoại, và giữ nguyên lời đọc. approvedScreenText chỉ áp dụng cho cảnh tương ứng. Đổi nhỏ trong mã (màu, chữ, vị trí, mốc chuyển động) thì ưu tiên replacements [{search,replace}]: mỗi search phải chép đúng một đoạn duy nhất từ tsx hiện tại; chỉ trả đoạn thay đổi, không chép lại cả cảnh. Đổi toàn bộ thiết kế thì trả tsx hoàn chỉnh riêng cảnh đó. Không trả đồng thời tsx và replacements. Có thể update/add/remove cảnh; add dùng ID mới và insertAfter (hoặc thêm cuối), sceneOrder chỉ trả khi đổi thứ tự và phải chứa mọi ID còn lại. durationSeconds là độ dài cảnh: muốn ngắn hơn lời đọc thì viết lại line tương ứng, không cắt cụt câu nói. musicMood chỉ trả khi đổi nhạc; caption chỉ trả khi sửa caption. Yêu cầu hiện tại của người dùng được ưu tiên, không tự áp phong cách/thời lượng mẫu.'+(targets?'\nExplicit scope: edit only targetScenes. otherSceneContext supplies narrative context, not editable code. Do not change caption, music, scene order, or add/remove scenes.':''),{instruction,evidence,referencePhotos,selectedScene,caption,format:d.format,channelProfile:d.channelProfile,channel:d.channel,skill:d.skill?.instructions||'',facts:d.plan?.facts||[],sources:d.sources.map(s=>({id:s.id,text:s.extracted})),targetScenes:targets,otherSceneContext:packet.otherSceneContext,scenes:packet.scenes.map(c=>({...c,approvedScreenText:d.plan?.scenes.find(s=>s.sceneId===c.scene)?.screenText}))},photos,undefined,{effort:'high',context:packet.context,role:'scene'});
  assertTimelineScope(result,targets);return result;
 }finally{if(dir)await rm(dir,{recursive:true,force:true});}
}
export async function applyTimelineEdit(d:Detail,timeline:TimelineState,caption:string,result:TimelineEdit,instruction:string,verified:Record<string,{input:string;tsx:string}>,scopedRepair=false){
 assertTimelineScope(result,d.state.request?.targetScenes);
 const t=structuredClone(timeline);const touched=new Set<string>();
 const preparedTsx=new Map<string,string>();
 const verifyQueue:{scene:string;visual:Clip;nextTsx:string;line?:string}[]=[];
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
  if(nextTsx!==undefined)verifyQueue.push({scene:edit.scene,visual,nextTsx,line:edit.line});
 }
 for(const item of verifyQueue){
  const original=d.plan?.scenes.find(scene=>scene.sceneId===item.scene);
  const line=item.line??(timeline.tracks.voice.find(v=>v.scene===item.scene)?.text||item.visual.text||'');
  const reviewScene={...original,sceneId:item.scene,line,source:null,tsx:item.nextTsx};
  const input=contentKey(reviewScene,sceneContentContext(d,reviewScene));
  const checked=verified[item.scene];
  if(checked?.input!==input)throw Error('n8n has not verified edited scene '+item.scene);
  preparedTsx.set(item.scene,checked.tsx);
 }
 for(const edit of result.edits){
  if(edit.operation==='remove')continue;
  const visual=t.tracks.visual.find(c=>c.scene===edit.scene)!;
  const verified=preparedTsx.get(edit.scene);
  if(verified!==undefined){
   visual.code=await compileScene(verified);visual.tsx=verified;delete visual.svg;
  }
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
 return {summary:result.summary,caption:nextCaption,timeline:validate(t,d)};
}

export function romanPronunciationTarget(instruction:string){
 const text=instruction.normalize('NFC').trim().replace(/[.!?]+$/,'');
 const change=/^(.+?)\s+(?:là số la mã\s+)?(?:phải\s+)?đọc là\s+(.+)$/iu.exec(text)||/^đọc\s+(.+?)\s+thành\s+(.+)$/iu.exec(text);
 if(!change)return;
 const before=change[1].replace(/^['"“]|['"”]$/g,'').trim().replace(/\s+/g,' ');
 const after=change[2].replace(/^['"“]|['"”]$/g,'').trim();
 if(before.split(' ').length>3||spokenRomanHeadings(before)===before||speechTokens(before).join(' ')!==speechTokens(after).join(' '))return;
 return before.normalize('NFKC').toLocaleLowerCase('vi');
}

export async function applyRomanPronunciation(d:Detail,timeline:TimelineState,caption:string,instruction:string){
 const target=romanPronunciationTarget(instruction);
 if(!target||timeline.format!=='video')return;
 const edits=timeline.tracks.voice.flatMap(clip=>{
  if(!clip.text||clip.offset!==0||timeline.tracks.voice.filter(other=>other.scene===clip.scene).length!==1||!timeline.tracks.visual.some(visual=>visual.scene===clip.scene))return [];
  const before=clip.spoken||clip.text;
  const spoken=spokenRomanHeadings(before,target);
  return spoken===before?[]:[{id:clip.id,text:clip.text,spoken:clip.spoken?spoken:pronounce(spoken,d.brand.dictionary)}];
 });
 if(!edits.length)return;
 const next=structuredClone(timeline);
 for(const [index,edit] of edits.entries()){
  const audio=await activity(`Đang tạo lại phát âm · đoạn ${index+1}/${edits.length}`,36,()=>voice(edit.text,d.brand,edit.spoken));
  replaceVoice(next,edit.id,edit.text,audio,true);
 }
 return {summary:`Đã sửa cách đọc số La Mã ở ${edits.length} đoạn giọng, giữ chữ hiển thị và mã cảnh.`,caption,timeline:validate(next,d)};
}
