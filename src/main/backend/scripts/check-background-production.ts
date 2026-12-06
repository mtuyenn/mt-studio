import assert from 'node:assert/strict';
import {readFile,rm,rmdir} from 'node:fs/promises';
import path from 'node:path';
import {mock} from 'node:test';
import {chromium} from 'playwright-core';
import type {Detail,Plan} from '../../../shared/types';
import {db,storage} from '../src/config/db';
import {ffmpeg,run} from '../src/config/media';
import {createAgentWorkspace,finishAgentWorkspace} from '../src/services/agentWorkspaces';
import {backdropPictures,recentPictures} from '../src/services/designPictures';
let calls=0;
let omitExpansion=false;
let backgroundFields:unknown={backdrop:sceneBackdrop()};
function sceneBackdrop(){return {color:'#123456',opacity:0,blur:0,panY:0};}
mock.module('../src/services/agents/cli.ts',{exports:{model:'fixture',ask:async(schema:any,_guide:string,input:any,images:string[])=>{
 calls++;
 if(input.wordingExpansion)return schema.parse({replacements:omitExpansion?[{search:'top:80',replace:'top:80'}]:[{search:'<strong>{"Mới A"}</strong>',replace:'<strong>{"Mới A"}</strong><p>{"Mới B"}</p>'}]});
 if(input.sceneFieldsRepair)return schema.parse([{sceneId:'two',fields:backgroundFields}]);
 assert.ok(input.proposedBackdrops.length);
 assert.deepEqual(input.proposedBackdrops.map((p:any)=>p.photoIndex),[1,2]);
 assert.equal(images.length,3);
 return schema.parse({duplicates:true,reason:'The two plans repeat a centered arch despite new names and colors.',storyIssues:[]});
}}});
const {designOverlap,explicitVisualReuse}=await import('../src/services/creative');
const {reviseSceneFields}=await import('../src/services/agents/StoryboardAgent');
const {updateApprovedWording}=await import('../src/services/sceneCorrection');
const d={format:'post',channel:'TikTok',template:'auto',brand:{color:'#111111'}} as Detail;
const scene=(id:string,color:string):Plan['scenes'][number]=>({sceneId:id,line:'A',source:null,backdrop:{
 color:'#000000',opacity:0,blur:0,panY:0,svgOpacity:1,
 svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350"><rect width="1080" height="1350" fill="'+color+'"/></svg>',
}});
const previousPicturesCache=process.env.STUDIO_PICTURE_CACHE_DIR,cache=await createAgentWorkspace();
process.env.STUDIO_PICTURE_CACHE_DIR=cache;
try{
 const scenes=[scene('one','#ff0000'),scene('two','#0000ff')];
 const images=await backdropPictures(d,scenes);
 assert.ok(images.every(p=>p.file.startsWith(cache+path.sep)),'fixture images stay outside production cache');
 assert.equal(images.length,2);
 const again=await backdropPictures(d,scenes);
 assert.deepEqual(again,images);
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage();
  for(const [i,picture] of images.entries()){
   const data=(await readFile(picture.file)).toString('base64');
   const pixel=await page.evaluate(async(data)=>{
    const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
    return [...context.getImageData(Math.floor(image.width/2),Math.floor(image.height/2),1,1).data];
   },data);
   assert.deepEqual(pixel,i===0?[255,0,0,255]:[0,0,255,255]);
  }
 }finally{await browser.close();}
 const finding=await designOverlap(undefined,[{id:'older'}],{},[images[0].file],{scenes,copy:{}},images);
 assert.match(finding!.duplicateReason!,/arch/);
 assert.equal(calls,1);
 const old={line:'Đọc cũ',screenText:['Mức cũ'],source:null,tsx:'export default function Scene(){return <div style={{top:80,color:"red"}}><strong>Mức cũ</strong><span>{"Đọc cũ"}</span></div>}'} as Plan['scenes'][number];
 const patched=await updateApprovedWording(old,{...old,line:'Đọc mới',screenText:['Mức mới']});
 assert.match(patched,/Mức mới/);assert.match(patched,/Đọc mới/);
 assert.match(patched,/style=\{\{top:80,color:"red"\}\}/);
 assert.doesNotMatch(patched,/Mức cũ|Đọc cũ/);
 assert.equal(calls,1,'literal text changes must not generate a new scene');
 const expanded=await updateApprovedWording(old,{...old,screenText:['Mới A','Mới B']});
 assert.match(expanded,/Mới A/);assert.match(expanded,/Mới B/);
 omitExpansion=true;
 await assert.rejects(()=>updateApprovedWording(old,{...old,screenText:['Mới A','Mới B']}),/chưa chứa đầy đủ/);
 assert.equal(explicitVisualReuse({repeatRequested:true},['Làm video mới']),false);
 assert.equal(explicitVisualReuse({repeatRequested:true,repeatRequestQuote:'video'},['Làm video mới']),false);
 assert.equal(explicitVisualReuse({repeatRequested:true,repeatRequestQuote:'Dùng lại nền cũ'},['Làm video mới']),false);
 assert.equal(explicitVisualReuse({repeatRequested:true,repeatRequestQuote:'Dùng lại nền cũ'},['Dùng lại nền cũ, đổi nội dung']),true);
 const templateRequest='Reuse the approved training template.';
 assert.equal(explicitVisualReuse({repeatRequested:true,repeatRequestQuote:templateRequest},[templateRequest]),true);
 assert.equal(explicitVisualReuse({repeatRequested:true,repeatRequestQuote:templateRequest},['Use a new composition.']),false);
 const findings=[{sceneId:'two',component:'background',reason:'Repeated arch'}];
 const edits=await reviseSceneFields([scenes[1]],findings,{},[]);
 assert.deepEqual(Object.keys(edits[0].fields),['backdrop']);
 backgroundFields={line:'Unexpected narration'};
 await assert.rejects(()=>reviseSceneFields([scenes[1]],findings,{},[]));
 const id=crypto.randomUUID(),file=path.join(storage,'exports','background-fixture-'+id+'.mp4');
 let pictures:Awaited<ReturnType<typeof recentPictures>>=[];
 try{
  await run(ffmpeg,['-y','-v','error','-f','lavfi','-i','color=c=red:s=1080x1920:r=30:d=1','-c:v','mpeg4','-pix_fmt','yuv420p','-metadata','comment='+id,file],{windowsHide:true});
  await db.query("INSERT INTO drafts(id,format,channel,template,export_path,output) VALUES (?,'video','TikTok','auto',?,?)",[id,file,JSON.stringify({timeline:{fps:30,tracks:{visual:[{scene:'fixture',start:0,duration:30}]}}})]);
  await db.query("INSERT INTO jobs(draft_id,status,state) VALUES (?,'failed',JSON_OBJECT())",[id]);
  pictures=await recentPictures([{id}]);
  assert.ok(pictures.length,'saved exports remain usable after editor saves clear job state');assert.ok(pictures.every(p=>p.draftId===id));
 }finally{
  await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);await rm(file,{force:true});
  for(const picture of pictures)await rm(picture.file,{force:true});
  for(const dir of new Set(pictures.map(p=>path.dirname(p.file))))if(path.dirname(dir)===path.join(storage,'references','analysis'))await rmdir(dir).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOTEMPTY'&&e.code!=='ENOENT')throw e;});
 }
 console.log('PASS actual production SVG pixels, cached previews, visual comparison attachments, literal wording without repaint, history from saved exports. All AI responses are fixtures.');
}finally{
 if(previousPicturesCache===undefined)delete process.env.STUDIO_PICTURE_CACHE_DIR;else process.env.STUDIO_PICTURE_CACHE_DIR=previousPicturesCache;
 try{await finishAgentWorkspace(cache);}finally{await db.end();}
}
