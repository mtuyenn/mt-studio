import {resolveCue,type NarrationCue} from '../../../../shared/narration';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {storage} from '../config/db';
import {ffprobe,run} from '../config/media';
import type {Plan,Clip} from '../../../../shared/types';
export async function audioAsset(id:string){
 const catalog=JSON.parse(await readFile(path.join(storage,'music/catalog.json'),'utf8').catch(()=>{throw Error('Chạy npm run audio để tải kho nhạc và SFX thật.');})) as {id:string;file:string;title:string;license:string}[];
 const asset=catalog.find(a=>a.id===id);if(!asset)throw Error('Không có âm thanh '+id);
 const probe=await run(ffprobe,['-v','error','-show_entries','format=duration','-of','default=nk=1:nw=1',path.join(storage,'music',asset.file)],{windowsHide:true});
 return {...asset,media:'/media/music/'+asset.file,frames:Math.ceil(Number(probe.stdout)*30)};
}
export function declaredSounds(scene:Plan['scenes'][number]){
 if(scene.sounds)return scene.sounds;
 const sounds:NonNullable<Plan['scenes'][number]['sounds']>=[];
 const source=scene.tsx||scene.svg||'';const pattern=/data-fx\s*=\s*["']([^"']+)["']([^>]*?)(?:>|\/?>)/g;
 for(const match of source.matchAll(pattern)){const fx=match[1];const effect=fx==='pop'?'pop':fx==='click'?'click':/slide|wipe|whoosh/.test(fx)?'whoosh':null;if(!effect)continue;
  const at=Number(/data-at\s*=\s*["']([\d.]+)["']/.exec(match[2])?.[1]||0);sounds.push({effect,at});}
 return sounds;
}
export async function soundClips(scene:Plan['scenes'][number],start:number,length:number,cues:NarrationCue[]):Promise<Clip[]>{
 const clips:Clip[]=[];const occupied=new Set<number>();
 for(const sound of declaredSounds(scene)){
  const cue=sound.word?resolveCue(cues,sound.word):undefined;
  // A phrase removed or moved by a scene edit must not fire at its old fallback.
  if(sound.word&&!cue)continue;
  const at=cue?cue.at:Math.round(sound.at*30);if(at>=length||occupied.has(at))continue;occupied.add(at);
  const asset=await audioAsset(sound.effect);clips.push({id:crypto.randomUUID(),scene:'sfx',label:asset.title,start:start+at,duration:Math.min(length-at,asset.frames),sourceFrames:asset.frames,offset:0,media:asset.media,volume:sound.volume??.3,sfx:true,cuePhrase:sound.word,cueFallback:Math.round(sound.at*30),cueTiming:cue});
 }return clips;
}
