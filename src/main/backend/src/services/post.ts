import type {Brand,Channel,Clip,Plan,Source,Template,TimelineState} from '../../../../shared/types';
import {visualSource} from './artifacts';
import {clipBackground} from './validate';
import {motionProvider} from './scene';
import {compileScene} from './sceneCode';
export function base(brand:Brand,channel:Channel,template:Template,video:boolean):TimelineState{
 return {format:video?'video':'post',fps:30,width:1080,height:video?1920:1350,channel,template,color:brand.color,tracks:{visual:[],text:[],voice:[],music:[]}};
}
export function layer(scene:string,start:number,duration:number,text:string,role:Clip['role'],y:number,size:number):Clip{
 return {id:crypto.randomUUID(),scene,start,duration,offset:0,text,label:role==='cta'?'Kêu gọi hành động':role==='logo'?'Thương hiệu':role==='price'?'Giá':role==='subtitle'?'Phụ đề':'Tiêu đề',x:0.08,y,size,role};
}
export function logo(brand:Brand,start:number,length:number,scene:string){return {...layer(scene,start,length,brand.name,'logo',0.06,30),media:brand.logo||undefined};}
export async function post(brand:Brand,channel:Channel,template:Template,p:Plan,images:Source[]){
 const t=base(brand,channel,template,false);const scene='poster';
 const heroScene=p.scenes.find(s=>s.tsx||s.svg);
 const chosenImg=heroScene?.source!=null?(images.find(x=>x.id===heroScene.source)||images[0]):images[0];
 const visual=await motionProvider.create(chosenImg?visualSource(chosenImg,heroScene?.sourcePage):undefined,scene,0,1);
 if(heroScene?.svg||heroScene?.tsx){
  Object.assign(visual,{backdrop:heroScene.backdrop,tsx:heroScene.tsx,code:heroScene.tsx?await compileScene(heroScene.tsx):undefined,svg:heroScene.svg,background:clipBackground(heroScene.background,brand.color),canvasTheme:heroScene.canvasTheme||'custom'});
  if(heroScene.focus)Object.assign(visual,{focalX:heroScene.focus.x,focalY:heroScene.focus.y});
  t.tracks.visual.push(visual);
  if(brand.logo)t.tracks.text.push(logo(brand,0,1,scene));
 }else{
  t.tracks.visual.push(visual);
  t.tracks.text.push(logo(brand,0,1,scene),{...layer(scene,0,1,p.title||p.angle,'title',0.56,64),keywords:p.keywords},layer(scene,0,1,p.cta,'cta',0.87,32));
  if(p.price)t.tracks.text.push(layer(scene,0,1,p.price,'price',0.79,46));
 }
 return t;
}
