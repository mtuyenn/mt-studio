import path from 'node:path';
import {access,mkdir,readFile,rename,rm} from 'node:fs/promises';
import {storage,rows} from '../config/db';
import {fingerprint,fileIdentity} from './artifacts';
import {run} from '../config/media';
import {evidenceFileIdentity} from './reviewEvidence';

type Picture={file:string;hash:string};
type Reference={name:string;hash:string};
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
 for(const {id} of recent.slice(0,3)){
  const [row]=await rows<{shots:{scene:string;file:string}[]|null}>(
   "SELECT JSON_EXTRACT(state,'$.cutreview.shots') shots FROM jobs WHERE draft_id=?",[id]);
  if(!row?.shots?.length)continue;
  const images=await previousPictures({cutreview:{shots:row.shots}},'');
  if(images.length)return images;
 }
 return [];
}
export async function referenceBoard(refs:Reference[]){
 const items=refs.filter(r=>/^[a-f0-9]{64}$/.test(r.hash)).slice(0,8);
 if(!items.length)return;
 const dir=path.join(storage,'references/analysis');
 const files=items.map(r=>path.join(dir,r.hash+'-2.jpg'));
 const hash=fingerprint([await fileIdentity('scripts/reference-board.py'),await Promise.all(files.map(fileIdentity))]);
 const file=path.join(dir,'board-'+hash+'.jpg');
 try{await access(file);}catch{await mkdir(dir,{recursive:true});const temp=path.join(dir,crypto.randomUUID()+'.jpg');
  try{await run(process.env.PYTHON||'python',['scripts/reference-board.py',temp,...files],{windowsHide:true});await rename(temp,file);}finally{await rm(temp,{force:true});}
 }
 return {file,hash:await fileIdentity(file),names:items.map(r=>r.name)};
}
export function photoRoles(sourceCount:number,neighborCount:number,board:{names:string[]}|undefined,priorCount:number,currentCount=0){
 const firstStyle=sourceCount+currentCount+neighborCount;
 return {
  sourceIndices:Array.from({length:sourceCount},(_,i)=>i),
  neighborIndices:Array.from({length:neighborCount},(_,i)=>sourceCount+currentCount+i),
  ...(currentCount?{currentSceneIndices:Array.from({length:currentCount},(_,i)=>sourceCount+i)}:{}),
  referenceBoard:board?{index:firstStyle,names:board.names}:undefined,
  priorStyleIndices:Array.from({length:priorCount},(_,i)=>firstStyle+Number(!!board)+i)
 };
}
export async function designPictures(board:{file:string;hash:string}|undefined,previous:Picture[]=[]){
 const pictures=[...(board?[board]:[]),...previous];
 for(const {file,hash} of pictures)if(await evidenceFileIdentity(file)!==hash)throw Error('Ảnh tham chiếu phong cách đã đổi; cần nạp lại trước khi dựng.');
 return pictures.map(p=>p.file);
}
