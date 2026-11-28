import type {Clip,Source} from '../../../../shared/types';
export interface SceneClipProvider {create(source:Source|undefined,scene:string,start:number,duration:number):Promise<Clip>}
export const motionProvider:SceneClipProvider={async create(source,scene,start,duration){
 const boxes=source?.analysis?.boxes||[];
 const x=boxes.length?boxes.reduce((n,b)=>n+b.x+b.w/2,0)/boxes.length:0.5;
 const y=boxes.length?boxes.reduce((n,b)=>n+b.y+b.h/2,0)/boxes.length:0.5;
 return {id:crypto.randomUUID(),scene,label:source?.label||'Nền đồ họa',start,duration,offset:0,media:source?.media||undefined,focalX:x,focalY:y,fit:'contain'};
}};
