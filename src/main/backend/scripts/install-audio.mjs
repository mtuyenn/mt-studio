import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {load} from 'cheerio';
import {createHash} from 'node:crypto';
const dir=path.resolve(process.env.STORAGE_DIR||'../../../storage','music');await mkdir(dir,{recursive:true});
const cachedCatalog=await readFile(path.join(dir,'catalog.json'),'utf8').then(JSON.parse).catch(()=>[]);
if(!process.argv.includes('--refresh'))try{
 const catalog=JSON.parse(await readFile(path.join(dir,'catalog.json'),'utf8'));
 const required=['piano','cello','upbeat','whoosh','pop','click'];
 if(required.every(id=>catalog.some(asset=>asset.id===id))){for(const asset of catalog){const bytes=await readFile(path.join(dir,asset.file));if(createHash('sha256').update(bytes).digest('hex')!==asset.sha256)throw Error('Audio hash mismatch');}console.log('Kho nhạc và SFX đã có đủ; SHA-256 hợp lệ.');process.exit(0);}
}catch{}
const music=[
 {id:'piano',title:'Silent Descent',author:'Eugenio Mininni',url:'https://assets.mixkit.co/music/614/614.mp3',source:'https://mixkit.co/free-stock-music/instrument/piano/'},
 {id:'cello',title:'Skyline',author:'Eugenio Mininni',url:'https://assets.mixkit.co/music/601/601.mp3',source:'https://mixkit.co/free-stock-music/instrument/cello/'},
 {id:'upbeat',title:'Feeling Happy',author:'Ahjay Stelino',url:'https://assets.mixkit.co/music/5/5.mp3',source:'https://mixkit.co/free-stock-music/instrument/piano/'},
];
const assets=[];
for(const track of music){const html=await (await fetch(track.source)).text();if(!html.includes(track.url)||!html.includes(track.title))throw Error('Không xác minh được nguồn nhạc '+track.id);assets.push({...track,license:'https://mixkit.co/license/#musicFree',file:track.id+'.mp3'});}
for(const [effect,slug,index] of [['whoosh','whoosh',1],['pop','pop',0],['click','click',0]]){
 const source='https://mixkit.co/free-sound-effects/'+slug+'/';const $=load(await (await fetch(source)).text());
 const node=$('[data-audio-player-preview-url-value]').eq(index);const url=node.attr('data-audio-player-preview-url-value');if(!url)throw Error('Thiếu SFX '+effect);
 const title=node.closest('.item-grid-card').find('h2').first().text().trim()||$('h2').eq(index).text().trim();assets.push({id:effect,title,author:'Mixkit contributor',url,source,license:'https://mixkit.co/license/#sfxFree',file:'sfx-'+effect+'.mp3'});
}
for(const asset of assets){let bytes;try{bytes=await readFile(path.join(dir,asset.file));const cached=cachedCatalog.find(a=>a.id===asset.id&&a.url===asset.url);if(!cached||createHash('sha256').update(bytes).digest('hex')!==cached.sha256)throw Error('Missing or changed cached asset');}catch{const response=await fetch(asset.url);if(!response.ok)throw Error('Download '+response.status);bytes=Buffer.from(await response.arrayBuffer());await writeFile(path.join(dir,asset.file),bytes);}
 if(bytes.length<1000)throw Error('Tệp âm thanh không hợp lệ');asset.sha256=createHash('sha256').update(bytes).digest('hex');console.log(asset.id,asset.title,bytes.length+' bytes');}
await writeFile(path.join(dir,'catalog.json'),JSON.stringify(assets,null,2));
await writeFile(path.join(dir,'LICENSES.txt'),'Mixkit stock music / SFX: locally downloaded for incorporation in finished videos. Do not redistribute the raw files as a stock library.\n'+assets.map(a=>`${a.file}: ${a.title} — ${a.author}\n${a.source}\n${a.license}\nSHA256 ${a.sha256}`).join('\n\n'));
