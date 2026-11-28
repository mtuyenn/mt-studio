import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {focusPictures} from './reviewEvidence';
import {run} from '../config/media';
import type {TimelineState} from '../../../../shared/types';

export function motionWindows(start:number,frames:number,fps:number){
 return [.12,.5,.88].map(ratio=>{
  const center=Math.round((frames-1)*ratio),step=Math.max(1,Math.round(fps/10));
  return [-2,-1,0,1,2].map(delta=>start+Math.max(0,Math.min(frames-1,center+delta*step)));
 });
}
export async function motionEvidence(t:TimelineState,encoded:string,dir:string,samples:{frame:number;scene:string;label:string;file:string}[]){
 const groups=t.tracks.visual.filter(c=>c.scene!=='channel-outro').map((c,i)=>({
  scene:c.scene,file:path.join(dir,'motion-'+i+'.jpg'),windows:motionWindows(c.start,c.duration,t.fps)
 }));
 const frames=groups.flatMap(g=>g.windows.flat());
 const shots=await focusPictures(t,encoded,dir,frames,samples);
 const byFrame=new Map(shots.map(s=>[s.frame,s]));
 const strips=groups.map(g=>({...g,windows:g.windows.map(window=>window.map(frame=>byFrame.get(frame)!))}));
 const manifest=path.join(dir,'motion.json');await writeFile(manifest,JSON.stringify(strips));
 if(strips.length)await run(process.env.PYTHON||'python',['scripts/motion-strips.py',manifest],{windowsHide:true,timeout:120000});
 return {strips,shots,manifest};
}
