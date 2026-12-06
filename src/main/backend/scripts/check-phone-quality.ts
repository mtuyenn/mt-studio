import assert from 'node:assert/strict';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {storage} from '../src/config/db';
import {run} from '../src/config/media';
import {phoneEvidence,phoneIssues} from '../src/services/phoneQuality';

const dir=path.join(storage,'runtime','phone-quality-'+crypto.randomUUID());await mkdir(dir,{recursive:true});
try{
 const script=`from PIL import Image,ImageDraw,ImageFont
import sys,os
root=sys.argv[1]
for name,size in [('small',42),('good',100)]:
 im=Image.new('RGB',(1080,1920),'#080c14');d=ImageDraw.Draw(im);d.rectangle((160,600,920,1250),fill='#70a8c0');d.text((90,350),'PHONE LABEL',font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',size),fill='white');im.save(os.path.join(root,name+'.png'))
Image.new('RGB',(1080,1920),'#080c14').save(os.path.join(root,'dim.png'))
for name,large_bot,large_handle in [('duplicate',True,True),('partial',True,False)]:
 im=Image.new('RGB',(1080,1920),'white');d=ImageDraw.Draw(im)
 d.text((180,300),'MTstudio Bot',font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',36),fill='black')
 d.text((180,380),'@mtnstudio_bot',font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',36),fill='black')
 if large_bot:d.text((90,800),'MTstudio Bot',font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',100),fill='black')
 if large_handle:d.text((90,950),'@mtnstudio_bot',font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',100),fill='black')
 im.save(os.path.join(root,name+'.png'))
`;
 await run(process.env.PYTHON||'python',['-c',script,dir],{windowsHide:true});
 const t:any={format:'video',fps:30,tracks:{visual:[{scene:'one',start:0,duration:60}]}};
 const plan:any={scenes:[{sceneId:'one',screenText:['PHONE LABEL']}]};
 const makeShots=(name:string)=>[9,36,55].map(frame=>({scene:'one',frame,file:path.join(dir,name+'.png')}));
 const coverage=[{scene:1,labelIndex:0,frames:[9,55]}],hook={pass:true,frame:9,component:'wording' as const,reason:'Fixture semantic verdict'};
 const goodShots=makeShots('good'),good=await phoneEvidence(t,plan,goodShots,path.join(dir,'good'));
 assert.deepEqual(phoneIssues(t,plan,good.samples,coverage,hook,goodShots),[],'dark palette with large clear subject and readable text must pass');
 const smallShots=makeShots('small'),small=await phoneEvidence(t,plan,smallShots,path.join(dir,'small'));
 assert.ok(phoneIssues(t,plan,small.samples,coverage,hook,smallShots).some(i=>i.reason.includes('18 px')),'measured small required text blocks even with a positive model verdict');
 const dimShots=makeShots('dim'),dim=await phoneEvidence(t,{scenes:[]} as any,dimShots,path.join(dir,'dim'));
 assert.ok(phoneIssues(t,plan,dim.samples,[],hook,dimShots).some(i=>i.reason.includes('quá tối')));
 assert.ok(phoneIssues(t,plan,good.samples,coverage,undefined,goodShots).some(i=>i.component==='wording'));
 assert.ok(phoneIssues(t,plan,good.samples,coverage,{...hook,pass:false,reason:'Only a generic topic introduction'},goodShots).some(i=>i.component==='wording'));
 assert.ok(phoneIssues(t,plan,good.samples,coverage,{...hook,frame:999},goodShots).length);
 const duplicatePlan:any={scenes:[{sceneId:'one',screenText:['MTstudio Bot · @mtnstudio_bot']}]};
 const duplicateShots=makeShots('duplicate'),duplicate=await phoneEvidence(t,duplicatePlan,duplicateShots,path.join(dir,'duplicate'));
 assert.ok(duplicate.samples.every(s=>s.boxes.some(b=>b.h*s.height<18)&&s.boxes.some(b=>b.h*s.height>=18)),'real OCR must observe both the tiny source text and the readable caption');
 assert.deepEqual(phoneIssues(t,duplicatePlan,duplicate.samples,coverage,hook,duplicateShots),[],'a readable multi-line caption covers the same words repeated in a tiny source screenshot');
 const partialShots=makeShots('partial'),partial=await phoneEvidence(t,duplicatePlan,partialShots,path.join(dir,'partial'));
 assert.ok(phoneIssues(t,duplicatePlan,partial.samples,coverage,hook,partialShots).some(i=>i.reason.includes('18 px')),'a large brand name must not mask a distinct handle that is still only tiny');
 const mixed=duplicate.samples.map(s=>({...s,boxes:s.frame===9?s.boxes:s.boxes.filter(b=>b.h*s.height<18)}));
 assert.ok(phoneIssues(t,duplicatePlan,mixed,coverage,hook,duplicateShots).some(i=>i.reason.includes('18 px')),'readable words in one frame do not excuse tiny text in a different frame');
 console.log('PASS decoded-pixel phone QA: small text/dim focal content blocked, clear dark design passes, missing/weak/unobserved hook fails closed');
}finally{assert.equal(path.dirname(dir),path.resolve(storage,'runtime'));await rm(dir,{recursive:true,force:true});}
