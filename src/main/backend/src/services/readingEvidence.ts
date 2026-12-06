import type {Plan,TimelineState} from '../../../../shared/types';

export type ReadingCheck={scene:number;labelIndex:number;minFrames:number};
export type ReadingCoverage={scene:number;labelIndex:number;frames:number[]};

// Short headings get at least one second. Longer labels need proportionate time.
export function readingChecks(t:TimelineState,plan:Plan|null,targets?:ReadonlySet<string>):ReadingCheck[]{
 if(t.format!=='video')return [];
 return t.tracks.visual.flatMap((clip,i)=>{
  if(targets&&!targets.has(clip.scene))return [];
  const labels=plan?.scenes.find(s=>s.sceneId===clip.scene)?.screenText||[];
  return labels.flatMap((label,labelIndex)=>label.trim()?[{scene:i+1,labelIndex,minFrames:Math.max(t.fps,Math.ceil(label.trim().split(/\s+/u).length/4*t.fps))}]:[]);
 });
}

export function readingFrames(t:TimelineState,checks:ReadingCheck[]){
 return t.tracks.visual.flatMap((clip,i)=>{
  const budgets=checks.filter(c=>c.scene===i+1).map(c=>c.minFrames);
  if(!budgets.length)return [];
  return [...new Set([t.fps,Math.max(...budgets)])].map(n=>clip.start+Math.max(0,clip.duration-1-n));
 });
}

export function readingIssues(t:TimelineState,plan:Plan|null,checks:ReadingCheck[],coverage:ReadingCoverage[],samples:{scene:string;frame:number}[]){
 const observed=new Map(samples.map(s=>[s.frame,s.scene]));
 return checks.flatMap(check=>{
  const clip=t.tracks.visual[check.scene-1];
  const entries=coverage.filter(c=>c.scene===check.scene&&c.labelIndex===check.labelIndex);
  const frames=entries.length===1?[...new Set(entries[0].frames)].sort((a,b)=>a-b):[];
  const valid=frames.every(f=>Number.isSafeInteger(f)&&f>=clip.start&&f<clip.start+clip.duration&&observed.get(f)===clip.scene);
  if(valid&&frames.length>=2&&frames.at(-1)!-frames[0]>=check.minFrames)return [];
  const label=plan?.scenes.find(s=>s.sceneId===clip.scene)?.screenText?.[check.labelIndex]||'';
  return [{scene:check.scene,kind:'timing' as const,component:'timing' as const,reason:`Chữ "${label}" chưa có đủ bằng chứng đọc rõ trong ${(check.minFrames/t.fps).toFixed(2)} giây. Cần xuất hiện sớm hơn và giữ rõ trước khi chuyển cảnh; kiểm lại đúng cửa sổ đọc của cảnh này.`}];
 });
}
