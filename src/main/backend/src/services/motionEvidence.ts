import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {focusPictures} from './reviewEvidence';
import {run} from '../config/media';
import type {TimelineState} from '../../../../shared/types';

/** Up to four phone-size decoded stills per PNG. Keep the exact pixels and a frame-to-cell index. */
export async function repairStillPages(dir:string,shots:{scene:string;file:string;frame:number}[],pack:boolean){
 const files:string[]=[],stills:{photoIndex:number;cell:number;scene:string;frame:number}[]=[];
 const pages:{file:string;stills:typeof shots}[]=[];
 for(const scene of new Set(shots.map(s=>s.scene))){
  const frames=shots.filter(s=>s.scene===scene),size=pack?4:1;
  for(let start=0;start<frames.length;start+=size){
   const group=frames.slice(start,start+size),photoIndex=files.length;
   const file=group.length===1?group[0].file:path.join(dir,'repair-stills-'+photoIndex+'.png');
   files.push(file);
   if(group.length>1)pages.push({file,stills:group});
   group.forEach((s,cell)=>stills.push({photoIndex,cell,scene,frame:s.frame}));
  }
 }
 if(pages.length){
  const manifest=path.join(dir,'repair-stills.json');
  await writeFile(manifest,JSON.stringify(pages));
  await run(process.env.PYTHON||'python',['scripts/motion-strips.py',manifest],{windowsHide:true,timeout:120000});
 }
 return {files,stills};
}

export function motionWindows(start:number,frames:number,fps:number){
 return [.12,.5,.88].map(ratio=>{
  const center=Math.round((frames-1)*ratio),step=Math.max(1,Math.round(fps/10));
  return [-2,-1,0,1,2].map(delta=>start+Math.max(0,Math.min(frames-1,center+delta*step)));
 });
}
export async function motionEvidence(t:TimelineState,encoded:string,dir:string,samples:{frame:number;scene:string;label:string;file:string}[],scenes?:ReadonlySet<string>,repairFrames?:number[]){
 const groups=t.tracks.visual.filter(c=>c.scene!=='channel-outro'&&(!scenes||scenes.has(c.scene))).map((c,i)=>({
  scene:c.scene,file:path.join(dir,'motion-'+i+'.png'),windows:repairFrames?[[-2,-1,0,1,2].map(step=>{
   const at=repairFrames.find(f=>f>c.start&&f<c.start+c.duration-1)??c.start;
   return Math.min(c.start+c.duration-1,Math.max(c.start,at+step*Math.max(1,Math.round(t.fps/10))));
  })]:motionWindows(c.start,c.duration,t.fps)
 }));
 const frames=groups.flatMap(g=>g.windows.flat());
 const shots=await focusPictures(t,encoded,dir,frames,samples);
 const byFrame=new Map(shots.map(s=>[s.frame,s]));
 const strips=groups.map(g=>({...g,windows:g.windows.map(window=>window.map(frame=>byFrame.get(frame)!))}));
 const manifest=path.join(dir,'motion.json');await writeFile(manifest,JSON.stringify(strips));
 if(strips.length)await run(process.env.PYTHON||'python',['scripts/motion-strips.py',manifest],{windowsHide:true,timeout:120000});
 return {strips,shots,manifest};
}
