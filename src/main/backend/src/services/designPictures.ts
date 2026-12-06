import path from 'node:path';
import {access,mkdir,readFile,rename,rm} from 'node:fs/promises';
import {storage,rows,origin} from '../config/db';
import {fingerprint,fileIdentity} from './artifacts';
import {run} from '../config/media';
import {evidenceFileIdentity} from './reviewEvidence';
import {ffmpeg} from '../config/media';
import {openBrowser,renderStill,selectComposition} from '@remotion/renderer';
import {compositionBundle,rendererKey} from './render';
import {duration,type Detail,type Plan,type TimelineState} from '../../../../shared/types';

type Picture={file:string;hash:string;draftId?:string};
type Reference={name:string;hash:string};
const pictureCache=(kind:'analysis'|'backdrops')=>process.env.STUDIO_PICTURE_CACHE_DIR?path.resolve(process.env.STUDIO_PICTURE_CACHE_DIR,kind):path.join(storage,'references',kind);
export async function previousPictures(state:Record<string,any>,archive:string):Promise<Picture[]>{
 let prior=state;
 if(!prior.cutreview?.shots?.length&&state.previous){
  const file=path.resolve(state.previous);
  if(path.dirname(file)===path.resolve(archive))prior=JSON.parse(await readFile(file,'utf8')).state||{};
 }
 const shots=prior.cutreview?.shots||[];
 const scenes=[...new Set<string>(shots.map((s:{scene:string})=>s.scene))].filter(s=>s!=='channel-outro');
 const files=scenes.slice(0,3).map(scene=>{const list=shots.filter((s:{scene:string})=>s.scene===scene);return list[Math.floor(list.length*.68)].file as string;});
 const pictures:Picture[]=[];
 for(const file of files){try{pictures.push({file,hash:await evidenceFileIdentity(file)});}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}}
 return pictures;
}
// The latest comparable draft may predate structured design metadata.
export async function recentPictures(recent:{id:string}[]):Promise<Picture[]>{
 const result:Picture[]=[];
 const seen=new Set<string>();
 let compared=0;
 for(const {id} of recent){
  if(compared>=3)break;
  const [row]=await rows<{shots:{scene:string;file:string}[]|null;export_path:string|null;output:{timeline:TimelineState}|null}>(
   "SELECT JSON_EXTRACT(j.state,'$.cutreview.shots') shots,d.export_path,d.output FROM jobs j JOIN drafts d ON d.id=j.draft_id WHERE d.id=?",[id]);
  if(!row)continue;
  let images=(await previousPictures({cutreview:{shots:row.shots}},'')).slice(0,2);
  if(!images.length&&row.export_path&&row.output?.timeline){
   const file=path.resolve(row.export_path);
   if(!file.toLowerCase().startsWith(path.resolve(storage,'exports').toLowerCase()+path.sep))throw Error('Video tham chiếu nằm ngoài thư mục xuất.');
   try{
    const hash=await fileIdentity(file),dir=path.join(pictureCache('analysis'),hash);await mkdir(dir,{recursive:true});
    const final=(row.output as {finalized?:{frames:number}}).finalized;
    const clips=final?[.15,.65].map(r=>({start:Math.floor(final.frames*r),duration:1})):row.output.timeline.tracks.visual.filter(c=>c.scene!=='channel-outro');
    const selected=[...new Set([clips[0],clips[Math.floor(clips.length/2)]].filter(Boolean))];
    for(const clip of selected){
     const frame=clip.start+Math.floor(clip.duration*.65),image=path.join(dir,frame+'.png');
     try{await access(image);}catch{
      await run(ffmpeg,['-nostdin','-v','error','-ss',String(frame/row.output.timeline.fps),'-i',file,'-frames:v','1','-vf','scale=360:-2',image],{windowsHide:true});
     }
     images.push({file:image,hash:await evidenceFileIdentity(image)});
    }
   }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  }
  const unique=images.filter(image=>!seen.has(image.hash));
  if(!unique.length)continue;
  compared++;
  for(const image of unique){seen.add(image.hash);result.push({...image,draftId:id});}
 }
 return result;
}

// Inspect the backdrop that production will paint before paying to build foregrounds.
export async function backdropPictures(d:Detail,scenes:Plan['scenes']){
 const selected=[...new Set([scenes[0],scenes[Math.floor(scenes.length/2)],scenes.at(-1)].filter((s):s is Plan['scenes'][number]=>!!s))];
 const root=pictureCache('backdrops');await mkdir(root,{recursive:true});
 const renderer=await rendererKey(),pictures:{file:string;scene:string;hash:string}[]=[];
 let browser:Awaited<ReturnType<typeof openBrowser>>|undefined;
 try{
  for(const scene of selected){
   const clip={id:'backdrop',scene:scene.sceneId||'backdrop',label:'Backdrop',start:0,duration:30,offset:0,backdrop:scene.backdrop,background:scene.backdrop?.color||d.brand.color};
   const timeline:TimelineState={format:d.format,channel:d.channel,template:d.template,width:1080,height:d.format==='video'?1920:1350,fps:30,color:d.brand.color,tracks:{visual:[clip],text:[],voice:[],music:[]}};
   const key=fingerprint({renderer,timeline,media:scene.backdrop?.media?await evidenceFileIdentity(path.join(storage,scene.backdrop.media.slice(7))):undefined});
   const file=path.join(root,key+'.png');
   try{await access(file);}catch{
    const serveUrl=await compositionBundle(),inputProps={timeline,api:origin};
    const composition=await selectComposition({serveUrl,id:'Studio',inputProps});
    browser??=await openBrowser('chrome');
    await renderStill({serveUrl,inputProps,composition,frame:Math.floor(duration(timeline)*.5),scale:1/3,imageFormat:'png',output:file,puppeteerInstance:browser});
   }
   pictures.push({file,scene:clip.scene,hash:await evidenceFileIdentity(file)});
  }
  return pictures;
 }finally{await browser?.close({silent:true});}
}
export async function referenceBoard(refs:Reference[]){
 const items=refs.filter(r=>/^[a-f0-9]{64}$/.test(r.hash));
 if(!items.length)return;
 const sourceDir=path.join(storage,'references/analysis'),dir=pictureCache('analysis');
 const files=items.flatMap(r=>[0,1,2,3].map(index=>path.join(sourceDir,`${r.hash}-${index}.jpg`)));
 const hash=fingerprint([await fileIdentity('scripts/reference-board.py'),await Promise.all(files.map(fileIdentity))]);
 const file=path.join(dir,'board-'+hash+'.jpg');
 try{await access(file);}catch{await mkdir(dir,{recursive:true});const temp=path.join(dir,crypto.randomUUID()+'.jpg');
  try{await run(process.env.PYTHON||'python',['scripts/reference-board.py',temp,...files],{windowsHide:true});await rename(temp,file);}finally{await rm(temp,{force:true});}
 }
 return {file,hash:await fileIdentity(file),names:items.map(r=>r.name)};
}
export function photoRoles(sourceCount:number,neighborCount:number,board:{names:string[]}|undefined,priorCount:number,currentCount=0,backdropCount=0){
 const firstStyle=sourceCount+currentCount+neighborCount;
 return {
  sourceIndices:Array.from({length:sourceCount},(_,i)=>i),
  neighborIndices:Array.from({length:neighborCount},(_,i)=>sourceCount+currentCount+i),
  ...(currentCount?{currentSceneIndices:Array.from({length:currentCount},(_,i)=>sourceCount+i)}:{}),
  referenceBoard:board?{index:firstStyle,names:board.names}:undefined,
  priorStyleIndices:Array.from({length:priorCount},(_,i)=>firstStyle+Number(!!board)+i),
  ...(backdropCount?{backdropIndices:Array.from({length:backdropCount},(_,i)=>firstStyle+Number(!!board)+priorCount+i)}:{})
 };
}
export async function designPictures(board:{file:string;hash:string}|undefined,previous:Picture[]=[]){
 const pictures=[...(board?[board]:[]),...previous];
 for(const {file,hash} of pictures)if(await evidenceFileIdentity(file)!==hash)throw Error('Ảnh tham chiếu phong cách đã đổi; cần nạp lại trước khi dựng.');
 return pictures.map(p=>p.file);
}
