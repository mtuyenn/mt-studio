import * as SceneKit from './SceneKit';
import {resolveCue} from '../../../../shared/narration';
import React,{useEffect,useMemo,useState} from 'react';
import * as JSXRuntime from 'react/jsx-runtime';
import * as Remotion from 'remotion';
import * as Shapes from '@remotion/shapes';
import * as Paths from '@remotion/paths';
import * as Layout from '@remotion/layout-utils';
import * as Annotations from '@remotion/rough-notation';
import * as Transitions from '@remotion/transitions';
import * as Fade from '@remotion/transitions/fade';
import * as Slide from '@remotion/transitions/slide';
import * as Wipe from '@remotion/transitions/wipe';
import * as Flip from '@remotion/transitions/flip';
import * as ClockWipe from '@remotion/transitions/clock-wipe';
import {AbsoluteFill,Audio,Img,OffthreadVideo,Sequence,interpolate,spring,useCurrentFrame,useVideoConfig,delayRender,continueRender,cancelRender} from 'remotion';
import {replaceAssignedSourceLiteral} from '../../../../shared/sceneSource';
import {duration,tracks,type Clip,type TimelineState} from '../../../../shared/types';

export type StudioProps={timeline:TimelineState;api:string;editable?:boolean};
const compiled=new Map<string,React.ComponentType<any>>();
function sceneComponent(code:string){
 let component=compiled.get(code);if(component)return component;
 const module={exports:{} as {default?:React.ComponentType<any>}};
 const modules:Record<string,unknown>={'@studio/video':SceneKit,react:React,'react/jsx-runtime':JSXRuntime,remotion:Remotion,'@remotion/shapes':Shapes,'@remotion/paths':Paths,'@remotion/layout-utils':Layout,'@remotion/rough-notation':Annotations,'@remotion/transitions':Transitions,'@remotion/transitions/fade':Fade,'@remotion/transitions/slide':Slide,'@remotion/transitions/wipe':Wipe,'@remotion/transitions/flip':Flip,'@remotion/transitions/clock-wipe':ClockWipe};
 new Function('require','module','exports',code)((name:string)=>{if(!(name in modules))throw Error('Module không được hỗ trợ trong cảnh: '+name);return modules[name];},module,module.exports);
 component=module.exports.default;if(typeof component!=='function')throw Error('Cảnh Remotion cần export default một React component.');
 compiled.set(code,component);return component;
}
function Fonts({api}:{api:string}){
 const [handle]=useState(()=>delayRender('Nạp font tiếng Việt'));
 useEffect(()=>{let live=true;const link=document.createElement('link');link.rel='stylesheet';link.href=api+'/media/templates/pro-fonts/fonts.css';
 link.onload=()=>{Promise.all(['Be Vietnam Pro','Montserrat','Playfair Display'].map(name=>document.fonts.load('600 48px "'+name+'"'))).then(()=>{if(live)continueRender(handle);}).catch(cancelRender);};
 link.onerror=()=>cancelRender(Error('Không tải được font tiếng Việt'));document.head.appendChild(link);return()=>{live=false;link.remove();};},[api,handle]);return null;
}
function LegacySvg({clip,api}:{clip:Clip;api:string}){
 const frame=useCurrentFrame(),{fps}=useVideoConfig();
 const html=useMemo(()=>{
  const xml=new DOMParser().parseFromString(clip.svg||'','image/svg+xml');
  if(xml.querySelector('parsererror'))throw Error('SVG không hợp lệ: '+clip.scene);
  xml.querySelectorAll('script,foreignObject,iframe').forEach(n=>n.remove());
  xml.querySelectorAll('*').forEach(n=>{for(const a of [...n.attributes])if(/^on/i.test(a.name))n.removeAttribute(a.name);});
  xml.querySelectorAll('image').forEach(n=>{if(clip.media)n.setAttribute('href',api+clip.media);else n.remove();});
  xml.querySelectorAll('[data-fx]').forEach(n=>{
   const word=n.getAttribute('data-word')?.toLocaleLowerCase('vi');
   const cue=word?resolveCue(clip.cues||[],word):undefined;
   const at=cue?cue.at:Number(n.getAttribute('data-at')||0)*(clip.motionFrames||clip.duration);
   const f=frame-at;const p=interpolate(f,[0,Math.max(1,Number(n.getAttribute('data-duration')||.45)*fps)],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
   const fx=n.getAttribute('data-fx');const bounce=f<0?0:spring({frame:f,fps,config:{damping:15}});const original=n.getAttribute('transform')||'';
   n.setAttribute('opacity',String(p*Number(n.getAttribute('opacity')||1)));
   let transform='';
   if(fx==='pop')transform=`translate(540 960) scale(${bounce}) translate(-540 -960)`;
   if(fx==='grow'||fx==='wipe')transform=`scale(${p} 1)`;
   if(fx?.startsWith('slide'))transform=`translate(${fx==='slide-left'?(1-p)*160:fx==='slide-right'?-(1-p)*160:0} ${fx==='slide'||fx==='slide-up'?(1-p)*100:0})`;
   if(fx==='draw'||fx==='strike'){n.setAttribute('pathLength','1');n.setAttribute('stroke-dasharray','1');n.setAttribute('stroke-dashoffset',String(1-p));}
   if(transform)n.setAttribute('transform',original+' '+transform);
  });
  xml.documentElement.setAttribute('width','100%');xml.documentElement.setAttribute('height','100%');return new XMLSerializer().serializeToString(xml);
 },[clip,api,frame,fps]);
 return <AbsoluteFill dangerouslySetInnerHTML={{__html:html}}/>;
}
function Visual({clip,api}:{clip:Clip;api:string}){
 const frame=useCurrentFrame();const {fps}=useVideoConfig();
 const Scene=useMemo(()=>clip.code?sceneComponent(replaceAssignedSourceLiteral(clip.code,clip.media,api+(clip.media||''))):null,[clip.code,clip.media,api]);
 if(Scene)return <Scene mediaUrl={clip.media?api+clip.media:undefined} cues={clip.cues||[]} resolveCue={(phrase:string)=>resolveCue(clip.cues||[],phrase)} cueFrame={(phrase:string,fallback=0)=>resolveCue(clip.cues||[],phrase)?.at??fallback} sceneDurationInFrames={clip.duration} speechDurationInFrames={clip.speechFrames||clip.motionFrames||clip.duration} durationInFrames={clip.speechFrames?clip.duration:clip.motionFrames||clip.sourceFrames||clip.duration} narration={clip.text||''} frame={frame} fps={fps}/>;
 if(clip.svg)return <LegacySvg clip={clip} api={api}/>;
 return clip.media?<Img src={api+clip.media} style={{width:'100%',height:'100%',objectFit:clip.fit||'contain',objectPosition:`${(clip.focalX??.5)*100}% ${(clip.focalY??.5)*100}%`,transform:`scale(${1+frame/Math.max(1,clip.duration)*.045})`}}/>:null;
}
function TextLayer({clip,api,editable}:{clip:Clip;api:string;editable?:boolean}){
 const ink=clip.media?.match(/^\/media\/templates\/pro-ink-([a-f0-9]{6})\.png$/i)?.[1];
 const frame=useCurrentFrame(),{fps}=useVideoConfig();const p=spring({frame,fps,config:{damping:20}});
 return <div data-layer={clip.id} onPointerDown={editable?event=>{event.stopPropagation();event.preventDefault();const start={x:event.clientX,y:event.clientY};const bounds=event.currentTarget.closest('[data-stage]')!.getBoundingClientRect();const target=event.currentTarget;
  parent.postMessage({studio:true,kind:'select',id:clip.id},'*');target.setPointerCapture(event.pointerId);
  target.onpointermove=e=>parent.postMessage({studio:true,kind:'drag',id:clip.id,x:Math.max(0,Math.min(1,(clip.x??.08)+(e.clientX-start.x)/bounds.width)),y:Math.max(0,Math.min(1,(clip.y??.5)+(e.clientY-start.y)/bounds.height))},'*');target.onpointerup=()=>{target.onpointermove=null;};
 }:undefined} style={{position:'absolute',left:(clip.x??.08)*1080,top:(clip.y??.5)*useVideoConfig().height,maxWidth:930,fontSize:clip.size||55,lineHeight:1.25,fontWeight:700,color:ink?'#'+ink:'white',opacity:p,transform:`translateY(${(1-p)*24}px)`,cursor:editable?'move':undefined}}>{clip.media&&!ink?<Img src={api+clip.media} style={{maxWidth:200,maxHeight:100}}/>:clip.text}</div>;
}
function AudioLayer({clip,api,music,timeline}:{clip:Clip;api:string;music:boolean;timeline:TimelineState}){
 const volume=(frame:number)=>{
  const fade=music?Math.min(1,frame/24,(clip.duration-frame)/30):clip.sfx?Math.min(1,(frame+1)/2,(clip.duration-frame)/3):1;
  const absolute=clip.start+frame;const duck=music?Math.max(0,...timeline.tracks.voice.map(v=>Math.max(0,Math.min(1,(absolute-v.start+8)/8,(v.start+v.duration+8-absolute)/8)))):0;
  return Math.max(0,(clip.volume??1)*fade*(1-duck*.52));
 };
 return <Audio src={api+clip.media} trimBefore={clip.offset} loop={music} loopVolumeCurveBehavior="extend" volume={volume}/>;
}
export function StudioComposition({timeline:t,api,editable}:StudioProps){
 return <AbsoluteFill data-stage style={{background:t.color,fontFamily:'"Be Vietnam Pro",sans-serif',overflow:'hidden'}}><Fonts api={api}/>
  {t.tracks.visual.map(c=><Sequence key={c.id} from={c.start} durationInFrames={c.duration}><Sequence from={-c.offset} durationInFrames={c.offset+c.duration}><AbsoluteFill style={{background:c.background||t.color}}><>{c.backdrop&&<SceneKit.Backdrop spec={c.backdrop} api={api} duration={c.duration}/>}<Visual clip={c} api={api}/></></AbsoluteFill></Sequence></Sequence>)}
  {t.tracks.text.map(c=><Sequence key={c.id} from={c.start} durationInFrames={c.duration}><TextLayer clip={c} api={api} editable={editable}/></Sequence>)}
  {(['voice','music'] as const).flatMap(k=>t.tracks[k].map(c=><Sequence key={c.id} from={c.start} durationInFrames={c.duration} layout="none"><AudioLayer clip={c} api={api} music={k==='music'&&!c.sfx} timeline={t}/></Sequence>))}
 </AbsoluteFill>;
}
