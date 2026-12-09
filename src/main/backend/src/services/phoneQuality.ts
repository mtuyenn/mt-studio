import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {z} from 'zod';
import {run} from '../config/media';
import type {Plan,TimelineState} from '../../../../shared/types';

export const hookReviewSchema=z.object({pass:z.boolean(),frame:z.number().int().nonnegative(),component:z.enum(['wording','foreground','timing']),reason:z.string().min(1)});
type Shot={scene:string;frame:number;file:string};
export type PhoneSample=Shot&{phoneFile:string;height:number;p95:number;brightFraction:number;ocrAvailable:boolean;boxes:{label:string;h:number}[]};
export const hookFrames=(t:TimelineState)=>{const c=t.tracks.visual.find(c=>c.scene!=='channel-outro');return c?[.3,1.5,2.8].map(s=>c.start+Math.min(c.duration-1,Math.round(s*t.fps))):[];};
export async function phoneEvidence(t:TimelineState,plan:Plan|null,shots:Shot[],dir:string,targets?:ReadonlySet<string>){
 const root=path.join(dir,'phone');await mkdir(root,{recursive:true});
 const selected:Shot[]=[];
 for(const clip of t.tracks.visual){
  if(clip.scene==='channel-outro'||targets&&!targets.has(clip.scene))continue;
  const available=shots.filter(s=>s.scene===clip.scene);if(!available.length)throw Error('Missing phone frame: '+clip.scene);
  for(const ratio of [.72,.92]){const target=clip.start+Math.floor(clip.duration*ratio);const closest=[...available].sort((a,b)=>Math.abs(a.frame-target)-Math.abs(b.frame-target))[0];if(!selected.some(s=>s.frame===closest.frame))selected.push(closest);}
 }
 for(const frame of hookFrames(t)){const shot=shots.find(s=>s.frame===frame);if(shot&&(!targets||targets.has(shot.scene))&&!selected.some(s=>s.frame===frame))selected.push(shot);}
 const input=selected.map(s=>({...s,phoneFile:path.join(root,s.frame+'.png')})),manifest=path.join(root,'input.json');await writeFile(manifest,JSON.stringify(input));
 const decoded=JSON.parse((await run(process.env.PYTHON||'python',['scripts/phone-evidence.py',manifest],{windowsHide:true,timeout:60000})).stdout) as PhoneSample[];
 const required=decoded.filter(s=>plan?.scenes.find(scene=>scene.sceneId===s.scene)?.screenText?.length);
 for(const sample of decoded){sample.boxes=[];sample.ocrAvailable=false;}
 if(required.length&&process.platform==='win32'){
  const list=path.join(root,'ocr-input.json');await writeFile(list,JSON.stringify(required.map(s=>s.file)));
  const batch=z.array(z.object({available:z.boolean(),boxes:z.array(z.object({label:z.string(),x:z.number(),y:z.number(),w:z.number(),h:z.number()}))})).length(required.length);
  const output=await run('powershell.exe',['-NoProfile','-File','scripts/ocr.ps1','-Manifest',list],{windowsHide:true,timeout:20000*required.length,maxBuffer:16*1024*1024});
  const results=batch.parse(JSON.parse(output.stdout));
  required.forEach((sample,i)=>{sample.boxes=results[i].boxes;sample.ocrAvailable=results[i].available;});
 }
 const file=path.join(root,'measurements.json');await writeFile(file,JSON.stringify(decoded));return {samples:decoded,file};
}
const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9 ]/g,' ').trim();
function distance(a:string,b:string){const row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let last=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,last+(a[i-1]===b[j-1]?0:1));last=old;}}return row[b.length];}
function matches(line:string,label:string){const a=normalize(line).split(/\s+/).filter(w=>w.length>1),b=normalize(label).split(/\s+/).filter(w=>w.length>1);const count=a.filter(w=>b.some(v=>distance(w,v)<=Math.max(1,Math.floor(Math.max(w.length,v.length)*.3)))).length;return a.length>0&&b.length>0&&count/a.length>=.6&&count/b.length>=.3;}
function matchedWords(line:string,label:string){
 const required=[...new Set(normalize(label).split(/\s+/).filter(w=>w.length>1))];
 return normalize(line).split(/\s+/).filter(w=>w.length>1).flatMap(word=>{
  // Exact/best matches keep similar brand words distinct (MTstudio vs mtnstudio).
  const ranked=required.map(value=>({value,d:distance(word,value)})).sort((a,b)=>a.d-b.d);
  const best=ranked[0];
  return best&&best.d<=Math.max(1,Math.floor(Math.max(word.length,best.value.length)*.3))&&(!ranked[1]||best.d<ranked[1].d)?[best.value]:[];
 });
}
export function phoneIssues(t:TimelineState,plan:Plan|null,samples:PhoneSample[],reading:{scene:number;labelIndex:number;frames:number[]}[],hook:z.infer<typeof hookReviewSchema>|undefined,observed:Shot[],targets?:ReadonlySet<string>){
 const issues:{scene:number;kind:'quality';component:'foreground'|'wording'|'timing';reason:string}[]=[];
 const first=t.tracks.visual.find(c=>c.scene!=='channel-outro');
 if(first&&(!targets||targets.has(first.scene))){
  const valid=hook&&observed.some(s=>s.scene===first.scene&&s.frame===hook.frame)&&hook.frame>=first.start&&hook.frame<Math.min(first.start+first.duration,first.start+3*t.fps);
  if(!valid||!hook?.pass)issues.push({scene:t.tracks.visual.indexOf(first)+1,kind:'quality',component:hook?.component||'wording',reason:valid?`Phần mở đầu chưa đạt mục tiêu của hồ sơ/yêu cầu hiện tại, frame ${hook!.frame}: ${hook!.reason}`:'Chưa có đánh giá phần mở đầu dựa trên khung hình thực tế được cấp. Đánh giá độ rõ ràng của chủ đề và mục tiêu theo hồ sơ đã chọn; không mặc định yêu cầu hook marketing.'});
 }
 for(const [index,clip]of t.tracks.visual.entries()){
  const measured=samples.filter(s=>s.scene===clip.scene);if(!measured.length)continue;
  if(measured.every(s=>s.p95<48&&s.brightFraction<.03))issues.push({scene:index+1,kind:'quality',component:'foreground',reason:`Điểm nhấn quá tối hoặc quá nhỏ trên điện thoại 360 px: các frame ${measured.map(s=>s.frame).join(', ')} có p95 dưới 48/255 và dưới 3% vùng nội dung đạt độ sáng 72/255. Tăng khả năng nhìn rõ và kích thước chủ thể/chữ chính; có thể giữ nền tối.`});
  for(const [labelIndex,label]of (plan?.scenes.find(s=>s.sceneId===clip.scene)?.screenText||[]).entries()){
   const span=reading.find(c=>c.scene===index+1&&c.labelIndex===labelIndex)?.frames||[];
   const candidates=measured.filter(s=>span.length<2||s.frame>=Math.min(...span)&&s.frame<=Math.max(...span));
   const small=candidates.flatMap(s=>{
    const relevant=s.boxes.filter(b=>matches(b.label,label));
    const readable=new Set(relevant.filter(b=>b.h*s.height>=18).flatMap(b=>matchedWords(b.label,label)));
    return relevant.filter(b=>{
     if(b.h*s.height>=18)return false;
     const words=matchedWords(b.label,label);
     // A source screenshot may repeat the required caption at a smaller size.
     // It is not a blocker when these same words are readable elsewhere in this
     // exact frame, including a caption split over several readable lines.
     return !words.length||!words.every(word=>readable.has(word));
    }).map(b=>({s,height:b.h*s.height}));
   });
   if(small.length){const worst=small.sort((a,b)=>a.height-b.height)[0];issues.push({scene:index+1,kind:'quality',component:'foreground',reason:`Chữ đã duyệt "${label}" chỉ cao khoảng ${worst.height.toFixed(1)} px ở điện thoại 360 px, frame ${worst.s.frame}; cần ít nhất 18 px chiều cao nét chữ để đọc thoải mái. Tăng cỡ chữ và sắp lại bố cục, giữ nguyên nội dung.`});}
  }
 }
 return issues;
}
export const phoneReviewRules='Return hookReview with pass, an actual supplied opening frame (<3 seconds), component and a specific reason. Use the indexed phone images (cell is zero-based, left-to-right, top-to-bottom). Cite what the viewer actually sees in the first three seconds and why that action, question or tension invites a second look. A topic label alone gives no such reason. During a full review, follow the opening promise through the turning point to the final payoff using the ordered frames and transcript. For a broken narrative handoff cite the scenes and observable consequence in issues. For a local repair inspect the affected handoff. Match the chosen audience and operator angle; taste alone is advisory. An educational problem statement, concrete input example or scientific question can pass without a sales hook. Apply marketing hooks or attention deadlines only when explicitly requested; do not invent claims or require commercial stakes, suspense or a CTA. Inspect phoneEvidence at 360 px without mentally enlarging it: brightness p95/brightFraction and OCR glyph heights are measurements from the decoded MP4. Required words should have at least 18 px glyph height at this width. Key imagery must remain recognizable on an ordinary phone. A dark background can pass when the subject and text are clear. Do not demote evidenced unreadability, underlit/tiny focal imagery or an evidenced failure of the selected client opening requirements to an aesthetic suggestion. Report local quality blockers with exact frames and route wording to direction, visual size/lighting to foreground.';
