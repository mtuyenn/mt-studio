import {z} from 'zod';
import {ask} from './cli';
import {agentSkill,briefSubject} from './agentSkills';
import {motionDirection} from './motionDirection';
import {copy as copySchema} from './CopywriterAgent';
import {visualIdentitySchema} from '../creative';
import {activity} from '../activity';
import type {Plan} from '../../../../../shared/types';
import type {NarrationCue} from '../../../../../shared/narration';
export const backdropSchema=z.object({color:z.string().regex(/^#[\da-f]{6}$/i),svg:z.string().max(16000).optional(),svgOpacity:z.number().min(0).max(1).optional(),media:z.string().optional(),opacity:z.number().min(0).max(1),blur:z.number().min(0).max(30),panY:z.number().min(-1500).max(1500)});
export const sound=z.object({effect:z.enum(['whoosh','pop','click']),at:z.number().nonnegative(),word:z.string().optional(),volume:z.number().min(0).max(1).optional()});
export const directedScene=z.object({
 sceneId:z.string().regex(/^[a-zA-Z0-9-]{1,80}$/).optional(),line:z.string(),source:z.number().int().nullable().describe('Visual media ID selected from brief.images, or null. This is not a factual citation ID. Use null when brief.images is empty; text source IDs belong only in the evidence ledger.'),tsx:z.string().min(20),durationSeconds:z.number().positive().optional(),
 sourcePage:z.number().int().positive().optional(),backdrop:backdropSchema.optional(),background:z.string().optional(),keywords:z.array(z.string()).optional(),beat:z.string().optional(),sounds:z.array(sound).optional(),
});
export const storyboard=z.object({musicMood:z.enum(['piano','cello','upbeat','none']),scenes:z.array(directedScene).min(1)});
export const directionScene=directedScene.omit({tsx:true}).extend({visualBrief:z.string(),screenText:z.array(z.string())});
export const direction=z.object({visualIdentity:visualIdentitySchema.optional(),artDirection:z.string(),musicMood:z.enum(['piano','cello','upbeat','none']),scenes:z.array(directionScene).min(1)});
export const sceneInstructions=[
 'A verified-anchor with granularity=utterance identifies a byte-verified separately synthesized audio container, including any leading silence. Use its entire phrase with the shared resolver for a trusted boundary. It is not a measured acoustic onset or a word clock; internal subphrases remain estimates. Preserve native boundaries and report uncertainty rather than treating WAV duration or an ASR transcript as word-timing evidence.',
 'Use cueFrame(phrase,fallbackFrame) or resolveCue(phrase) as the ONLY phrase resolver for text, motion and SFX. They support Vietnamese numbers and dates. Never find one token with includes or invent word timestamps. resolveCue returns provenance, granularity and evidence; estimate means unmeasured. sceneDurationInFrames and durationInFrames are total scene length for new scenes; speechDurationInFrames is measured WAV length. Keep an intentional visual continuation through the last frame and a visible incoming focal point at frame 0 unless the director asks otherwise.',
 'Build the requested video in React/Remotion, choosing its visual language and pace from the brief. Follow this client\'s selected template when supplied. Choose an appropriate structure when the brief leaves it open. There is no fixed word/scene quota or requirement for text, a hook or source imagery in every scene. When brief.channelProfile.outro is present, the backend supplies the follow clip and its narration. Keep the authored scenes focused on the story. Otherwise use the closing requested by this client; an explanation may end with its result without any invitation.',
 'tsx là một module TSX hoàn chỉnh export default React component Scene. Được import React từ react, API dựng hình từ remotion, @remotion/shapes, @remotion/paths, @remotion/layout-utils, @remotion/rough-notation, @remotion/transitions và các presentation /fade, /slide, /wipe, /flip, /clock-wipe. Tận dụng đo chữ, đường nét, khoanh/gạch/highlight và chuyển cảnh chính thức khi phù hợp; không cần tự viết lại chúng. Không đăng ký root/composition. Không import thư viện khác, gọi mạng, chạy lệnh hay dùng CSS animation/transition: chuyển động phải xác định theo useCurrentFrame, interpolate, spring và useVideoConfig.',
 'Component nhận props: mediaUrl (ảnh được chọn, có thể undefined), cues [{word,at}] theo frame giọng đọc, durationInFrames, narration, frame, fps. Có thể dùng useCurrentFrame() (frame cục bộ của cảnh). Kích thước 1080x1920 cho video, 1080x1350 cho post. Nếu format=post, đây là ảnh tĩnh hoàn chỉnh ngay frame 0. Tự sáng tạo SVG, gradient, hình, typography tiếng Việt, đường camera và chuyển động theo từng nhịp. Không giới hạn vào các data-fx có sẵn.',
 'Nhạc và giọng được hệ thống phối bên ngoài; không tạo Audio trong tsx. Trả musicMood hợp cảm xúc và sounds theo từng cảnh: at là giây từ đầu cảnh, word tùy chọn để khớp mốc đọc chính xác. Dùng điểm nhấn có chủ đích, tránh SFX dồn liên tục. Có thể thêm data-fx="whoosh|pop|click" và data-at (giây) vào JSX; backend sẽ tự xếp SFX nếu sounds chưa khai báo.',
 'line là lời thuyết minh, có thể rỗng cho cảnh chỉ hình; durationSeconds tùy chọn để chủ động nhịp nghỉ/chuyển cảnh. Tận dụng từng khoảng thời gian: các lớp xuất hiện theo ý, chi tiết phát triển, nhịp nghỉ có chủ đích; tránh để cả đoạn chữ hiện hết rồi đứng yên suốt cảnh.',
 'Phân biệt diễn đạt sáng tạo với dữ kiện kiểm chứng: tự do storytelling/ẩn dụ/tính từ, nhưng không bịa giá, giảm giá, cam kết, thông số hoặc đánh giá của khách hàng. Chỉ dùng nguồn đã được xác nhận trong brief.evidence. Thông tin không có thì bỏ, không tự lấp chỗ trống.',
 'Chữ hỗ trợ dấu tiếng Việt, đủ tương phản và không đè/chạm khung. Đồ họa minh họa không được trình bày thành số liệu kinh doanh có thật. source phải là ID ảnh có trong brief.images hoặc null; ảnh thật là lựa chọn nghệ thuật, không bắt buộc.',
 'Tài liệu về bố cục, cỡ chữ và ví dụ phong cách là tham khảo tùy chọn. Tự chọn mọi ý tưởng kịch bản, minh họa, cách trình bày chữ, khoảng trống và chuyển động; không phải tuân theo một công thức thiết kế hay điểm thẩm mỹ.'
].join('\n');
export async function StoryboardAgent(brief:unknown,copy:unknown,feedback:string[]){
 return ask(direction,await agentSkill('direction',briefSubject(brief))+'\nReturn narration in line, visible wording in screenText, visual direction in visualBrief, and sound choices in the supplied schema. Keep this step at the planning stage. For format=post, plan one complete static image.',{brief,copy,feedback},undefined,[],{role:'direction'});
}
export async function CreativeDirectorAgent(brief:unknown,styleImages:string[]=[]){
 return activity('Đang viết kịch bản và chọn ý tưởng hình ảnh',30,async()=>{
  const result=await ask(direction.extend({repeatRequested:z.boolean().describe("True when the selected client profile or current request explicitly asks to reuse a template, layout or visual setting. Ordinary brand colors alone do not establish this.").default(false),repeatRequestQuote:z.string().default('').describe('Exact quote from the selected client instructions or current request authorizing reuse; otherwise empty.'),visualIdentity:visualIdentitySchema,copy:copySchema,scenes:z.array(directionScene.extend({backdrop:backdropSchema})).min(1)}),await awaitInstructions(brief),{brief},styleImages,[],{role:'direction'});
  // With no selectable images, factual citation IDs cannot identify visual media.
  const images=(brief as {images?:unknown[]}).images;
  if(Array.isArray(images)&&images.length===0)
   result.scenes=result.scenes.map(({sourcePage:_page,...scene})=>({...scene,source:null}));
  return result;
 });
}
async function awaitInstructions(brief:unknown){return await agentSkill('direction',briefSubject(brief))+`
For video, use copy.angle to name the specific perspective from the operator's brief or, when left open, propose one grounded in the source. In the opening visualBrief, stage the first three seconds: what the viewer sees happen and the question or tension that creates, even with sound off. Write the first spoken line to advance that moment. Build the body around what changes the viewer’s prediction; each beat answers or complicates the previous one. End on a visible payoff to the opening, with a CTA where the client requests it. Use these existing fields; keep planning notes out of narration. Respect explicit client choices including a quiet opening.
Write concise production instructions. Compare alternative approaches in one brief sentence per field and commit to one. Put each visual decision in its owning field once. Background SVG contains only ambient environmental/peripheral shapes for the setting: never draw top-left index bars, header rules, badges or card boxes in backdrop.svg where foreground titles or cards sit. Never promise an unmeasured second count (such as "xem 50 giây") in captions or narration unless the operator explicitly requested that exact number. DifferenceFromRecent must identify visible spatial and material differences in areas left open by the brief. Preserve a recurring template, layout or setting explicitly selected in this client's instructions or current request, and provide its exact reuse quote. Within open areas, develop subject-specific imagery and composition. Without requested reuse, a new video needs an independent setting and compositional structure; recoloring or changing nouns in the same generic frame is insufficient. Brand colors alone do not authorize repeating a background.
When a reference board is supplied, each numbered row maps to a sample explicitly selected by this customer profile and shows four sampled moments. Extract only a technique that serves the current explanation or story. Create the new composition, imagery and scene progression from this video's own content; do not reproduce a sample's complete design, wording, branding or scene sequence. Ordered stills do not establish the full motion, timing or sound. Without selected references, derive the visual treatment from the subject and selected profile; do not assume a marketing sample library or a fixed set of visual motifs.
Develop two or three genuinely different approaches concisely, then choose one approach for production. Use the prior frames and recentVisuals to identify visible differences on several dimensions. Keep a recurring anchor across the cut (for example framing logic, motif, light or typography) and vary focal subject, scale and staging as the story progresses. Follow explicit operator requests for motion and backgrounds. Keep the focal imagery and Vietnamese text readable on a phone. Choose examples, terminology and coverage according to the selected customer and current video request. Detailed walkthroughs may retain the necessary steps, codes and supporting detail.
Plan and deliver a separately rendered backdrop asset for each scene. Choose supplied media copied EXACTLY from brief.images/pages when it provides appropriate imagery, compose original unlabeled SVG scenery when imagery is needed and unavailable, or use a solid base when foreground imagery carries the frame. Decorative SVG must use a full canvas viewBox and contain no text, script, external URL or images. A substantial background asset uses shapes, depth, materials, light and negative space suited to the subject, rather than a generic gradient or grid. Vary composition and scale across scenes within the selected identity.
For a requested moving PDF underlay, use the corresponding actual PDF page with low opacity, subtle blur and panY (positive moves DOWN). Set sourcePage when selecting a page. You may combine it with an independent SVG backdrop using svgOpacity for the SVG strength; low opacity for the PDF does not require the whole scene to be dark. Describe the chosen layers in visualBrief so the foreground artist leaves them visible. Do not fabricate documents or factual art. Put every visible factual label in the screenText of each scene that will display it, including recurring date or document headers. If a label is not needed, use a purely graphic anchor. Scope the story to the source. Return copy, artDirection, musicMood and scenes. For post, plan one complete static image.`;}
export function foregroundIdentity(identity:Plan['visualIdentity']){
 if(!identity)return;
 const {alternatives,differenceFromRecent,...chosen}=identity;
 return chosen;
}
export function foregroundScene(scene:Plan['scenes'][number],narration?:{frames:number;spoken:string;cues:NarrationCue[];timingNote?:string}|null){
 const {tsx,svg,backdrop,...direction}=scene;
 const background=backdrop&&(({svg,...spec})=>({...spec,hasVector:!!svg}))(backdrop);
 const speech=narration&&{frames:narration.frames,spoken:narration.spoken,timingNote:narration.timingNote,
  cues:narration.cues.map(({word,at,end,provenance,granularity})=>({word,at,end,provenance,granularity}))};
 return {...direction,backdrop:background,narration:speech};
}
export async function paintScene(brief:unknown,scene:unknown,index:number,otherScenes:unknown,images?:string[]){
 return activity('Đang dựng cảnh '+(index+1),58,async()=>ask(z.object({tsx:z.string().min(20)}),await instructionsForScene(brief),{brief,scene,index,otherScenes},images,undefined,{role:'scene'}));
}
async function instructionsForScene(brief:unknown){return await agentSkill('scene',briefSubject(brief))+'\n'+await motionDirection()+'\nYou own the actual foreground artwork. Follow the chosen visual identity and art direction. brief.productionNotes identifies implementation risks to solve with layout, staging and measured speech timing; it does not authorize changing approved factual wording. Use brief.photoRoles (zero-based attachment indices) for original source images and available continuity or style photos. backdropIndices show the actual separately rendered backdrop: place foreground titles, cards and subjects around its occupied regions, and do not redraw that background. Only source images establish factual content. Use only approved scene wording. Omit unapproved labels, figures, stamps and quantitative bars. Give the subject substantial frame area and keep copy readable on a phone. For multi-line Vietnamese titles and headings (especially uppercase with diacritics like Ạ, Ọ, Ấ, Ế), keep lineHeight >= 1.28 so diacritics never touch adjacent lines, and leave clear top/side margins so foreground headers and cards do not overlap ambient backdrop shapes or platform UI. Keep the root transparent for the separately rendered backdrop. Use local scrims for legibility. The shared @studio/video primitives are optional. Compose and animate original subject-specific artwork freely with the supported Remotion APIs and use the existing fonts and timing helpers. Preserve approved screenText/narration exactly for factual labels. Adjacent scenes guide continuity. When continuity evidence is absent, do not claim to have inspected it.';}

export async function reviseDirection(brief:unknown,current:unknown,findings:unknown,images:string[]=[],options:{preserveCopy?:boolean}={}){
 if(options.preserveCopy){
  const {copy,...story}=current as {copy:z.infer<typeof copySchema>}&Record<string,unknown>;
  const revised=await activity('Đang cô đọng cấu trúc theo brief',53,async()=>ask(direction,await agentSkill('direction',briefSubject(brief))+
   '\nRevise the story structure to meet the requested duration and level of detail. Remove optional whole scenes or secondary examples when needed; do not squeeze the same legal inventory into faster narration or smaller type. Keep the main message and source conditions of retained examples. Preserve surviving scene IDs, the selected visual identity, prepared ending and unaffected fields. Put literal visible wording only in screenText; visualBrief describes staging and references those entries without duplicating their text. Publishing copy is outside this revision and must not be returned. No TSX.',
   {preservePublishingCopy:true,brief,current:story,findings},images,[],{role:'direction',effort:'high'}));
  const ids=revised.scenes.flatMap(s=>s.sceneId?[s.sceneId]:[]);
  if(new Set(ids).size!==ids.length)throw Error('Director returned duplicate scene IDs');
  return {...revised,copy:copySchema.parse(copy)};
 }
 return activity('Đang sửa kịch bản theo kết quả QA',53,async()=>ask(direction.extend({copy:copySchema}),await agentSkill('direction',briefSubject(brief))+'\nRevise the current copy and story against the supplied findings and request. Aesthetic notes are advisory. Add, remove or reorder scenes and change narration where the revision calls for it. Preserve sceneId for surviving scenes and assign new IDs to additions. Preserve unaffected fields and source conditions. When visualIdentity exists, its material, lighting, layout, environment, motif and palette are the authoritative global visual choices. Preserve them for local repairs; update the relevant identity fields explicitly only when a global style change is required. Rewording artDirection alone does not request repainting every scene. Return the revised plan without TSX; keep the fact ledger intact.',{brief,current,findings},images,[],{role:'direction'}));
}

export async function reviseSceneFields(scenes:readonly (Partial<z.infer<typeof directionScene>> & {sceneId?:string})[],findings:unknown,brief:unknown,images:string[]){
 const fields=directionScene.omit({sceneId:true}).partial();
 const issues=Array.isArray(findings)?findings as {sceneId?:string;component?:string;kind?:string;reason?:string}[]:[];
 const chartDefect=(r?:string)=>/biểu đồ|sơ đồ|chart|diagram|thanh đo|progress bar/iu.test(r||'');
 const schema=z.array(z.object({sceneId:z.string(),fields})).min(1).refine(edits=>
  new Set(edits.map(edit=>edit.sceneId)).size===edits.length&&edits.every(edit=>{
   const related=issues.filter(i=>i.sceneId===edit.sceneId);
   const audioOnly=related.length>0&&related.every(i=>i.component==='audio');
   const backgroundOnly=related.length>0&&related.every(i=>i.component==='background');
   const wordingOnly=related.length>0&&related.every(i=>(i.kind==='facts'||i.kind==='text'||i.component==='wording')&&i.component!=='background'&&i.component!=='foreground'&&i.component!=='timing'&&!chartDefect(i.reason));
   return scenes.some(scene=>scene.sceneId===edit.sceneId)&&Object.keys(edit.fields).length>0&&
    (!audioOnly||Object.keys(edit.fields).every(key=>key==='sounds'))&&
    (!backgroundOnly||Object.keys(edit.fields).every(key=>key==='backdrop'||key==='background'))&&
    (!wordingOnly||Object.keys(edit.fields).every(key=>['line','screenText','durationSeconds','sounds'].includes(key)));
  }),
  {message:'Return unique supplied scene IDs and changed fields only'});
 return activity('Đang sửa kịch bản ở các cảnh bị báo',80,async()=>ask(schema,
  await agentSkill('direction',briefSubject(brief))+'\nRepair the evidenced defect using only the supplied scenes. Return only fields that need to change. Preserve all other words, visual intent, order and facts. For component=audio, fix only the scene sounds using the actual mixed offsets, duration and narration cues. For component=background, return only backdrop/background and create a visibly independent setting using the preserved foreground layout. For pure facts or text wording fixes (without background, foreground, timing or chart/diagram defects), edit ONLY line, screenText, durationSeconds or sounds — do NOT rewrite visualBrief, backdrop or background so existing scene artwork can be retained without repainting. Do not output a full plan or TSX.',
  {sceneFieldsRepair:true,scenes,findings,brief},images,[],{role:'direction'}));
}
