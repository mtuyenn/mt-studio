import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile,access,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {db,storage} from '../src/config/db';
import type {Detail,TimelineState} from '../../../shared/types';
let mode='valid',attached='',editCalls=0,hookAudits=0,neighborAudits=0;
mock.module('../src/services/agents/cli.ts',{exports:{model:'correction-fixture',ask:async(schema:any,_instruction:string,data:any,_photos:any,documents:string[]=[])=>{
 if(mode==='image'||mode==='image-compact'||mode==='image-outside'){
  assert.equal(data.imageSceneEdit,true);
  assert.equal(data.scene,'hook');assert.equal(data.scenes,undefined);
  assert.deepEqual(data.approved.screenText,['7 bước kiểm tra']);
  assert.equal(_photos.length,1);assert.equal(await readFile(_photos[0],'utf8'),'fixture original image');
  if(mode!=='image'){
   assert.equal(data.tsx,undefined);
   assert.ok(data.excerpts.some((part:any)=>part.code.includes('<SourceImage')));
   assert.ok(!JSON.stringify(data.excerpts).includes('FK_EXCLUDED'));
   return schema.parse({replacements:mode==='image-outside'
    ?[{search:'FK_EXCLUDED',replace:'Unexpected edit'}]
    :[{search:'<SourceImage src={mediaUrl} />',replace:'<span>7 bước kiểm tra</span>'}]});
  }
  return schema.parse({replacements:[{search:'filter:"blur(4px)"',replace:'filter:"blur(0px)"'}]});
 }
 if(mode==='chat'){
  if(data.context&&data.tsx&&!data.candidateStrings){
   assert.match(_instruction,/source-backed/);
   return schema.parse({replacements:[{search:'Kiểm tra &amp; phản ánh',replace:''}]});
  }
  if(data.instruction){
   editCalls++;
   assert.deepEqual(data.scenes.find((scene:any)=>scene.scene==='hook').approvedScreenText,['7 bước kiểm tra']);
   return schema.parse({summary:'Làm rõ ảnh',edits:[
    {scene:'neighbor',replacements:[{search:'filter:"blur(4px)"',replace:'filter:"blur(0px)"'}]},
    {scene:'hook',replacements:[{search:'filter:"blur(4px)"',replace:'filter:"blur(0px)"'},{search:'</div>',replace:'<b>Kiểm tra &amp; phản ánh</b></div>'}]}]});
  }
  if(data.candidateStrings){
   if(data.approved.screenText.includes('Cảnh tiếp theo')){neighborAudits++;return schema.parse({issues:[]});}
   if(++hookAudits===1)throw Error('fixture interrupted hook audit');
   return schema.parse({issues:data.candidateStrings.includes('Kiểm tra &amp; phản ánh')?['Nhãn mới "Kiểm tra &amp; phản ánh"']:[]});
  }
  throw Error('Unexpected edit step');
 }
 if(mode==='requested-table'){
  assert.match(_instruction,/not factual evidence/);
  assert.equal(data.context.evidence[0].text,'After C: g(G)=7; h(G)=0; queue=[G:7]');
  return schema.parse({replacements:[{search:'g(G)=9',replace:'g(G)=7'}]});
 }
 if(data.wordingExpansion){
  return schema.parse({replacements:[{search:'<span>Áp dụng cho</span><span>mọi doanh nghiệp</span>',replace:'<span>Chỉ áp dụng doanh nghiệp nhỏ</span>'}]});
 }
 assert.equal('tsx' in data,false,'normal corrections must not transmit the entire escaped module');
 if(mode==='qualifier'){
  assert.equal(data.candidates,undefined,'a missing qualifier cannot be handled by deleting isolated literal labels');
  assert.equal(documents.length,1);
  const original=await readFile(documents[0],'utf8');assert.ok(original.includes('<aside></aside>'));
  return schema.parse({replacements:[{search:'<aside></aside>',replace:'<aside>nếu có giấy xác nhận</aside>'},{search:'Miễn hoàn toàn',replace:''}]});
 }
 if(mode==='fallback'){assert.equal(documents.length,1);attached=documents[0];assert.equal(await readFile(attached,'utf8'),tsx);return schema.parse({replacements:[{search:'Rút ngắn 60%',replace:'Nội dung đã duyệt'}]});}
 assert.equal(JSON.stringify(data).includes('translateX'),false,'animation code is not part of the label-picker input');
 const node=mode==='template'?data.candidates.find((c:any)=>c.kind==='head'):data.candidates[0];
 return schema.parse({edits:[{nodeId:mode==='bad-id'?999:node.id,text:mode==='unapproved'?'HS 28.23':mode==='template'?'':mode==='attribute'?'Nội dung "đã duyệt"':'Nội dung đã duyệt'}]});
}}});
const {correctSceneText,updateApprovedWording}=await import('../src/services/sceneCorrection');
const {editFixture}=await import('./workflow-fixture');
const tsx="import {useCurrentFrame} from 'remotion';export default function Scene(){const f=useCurrentFrame();return <div style={{transform:`translateX(${f}px)`}}>Rút ngắn 60%</div>}";
try{
 const scene={sceneId:'test',line:'Nội dung đã duyệt',source:null,screenText:['Nội dung đã duyệt'],tsx};
 mode='requested-table';
 const table='export default function Scene(){return <div><b>g(G)=9</b><aside>Priority queue: G, f=7</aside></div>}';
 const correctedTable=await correctSceneText({...scene,tsx:table},['Incorrect g(G)=9; executed trace gives 7'],{request:'Thêm bảng g/h và priority queue',evidence:[{id:1,source:1,region:'Trace',text:'After C: g(G)=7; h(G)=0; queue=[G:7]'}]});
 assert.equal(correctedTable,table.replace('g(G)=9','g(G)=7'),'repair fixes the wrong value while retaining the explicitly requested queue');
 mode='valid';
 const corrected=await correctSceneText(scene,['Unsupported performance claim: Rút ngắn 60%']);
 assert.equal(corrected,tsx.replace('Rút ngắn 60%','{"Nội dung đã duyệt"}'));assert.equal(scene.tsx,tsx,'caller only commits after compilation and independent recheck');
 const chart='export default function Scene(){return <div>Ngưỡng nguồn<div style={{width:"23%",height:5}}/></div>}';
 assert.equal(await correctSceneText({...scene,tsx:chart},["Misleading numerical chart width: '23%'"]),chart.replace('<div style={{width:"23%",height:5}}/>',''));
 const labels='export default function Scene(){return <div><b>Thẩm định hàng hóa</b><b>Nội dung đã duyệt</b></div>}';
 assert.equal(await correctSceneText({...scene,tsx:labels},['Nhãn mới "Thẩm định hàng hóa"']),labels.replace('Thẩm định hàng hóa',''));
 mode='bad-id';await assert.rejects(correctSceneText(scene,['Rút ngắn 60%']),/ID chữ/);
 mode='unapproved';await assert.rejects(correctSceneText(scene,['Rút ngắn 60%']),/chưa được duyệt/);
 mode='template';const template="const code='28.23';export default function Scene(){return <div>{`HS ${code}`}</div>}";
 assert.equal(await correctSceneText({...scene,line:'Titan oxit (28.23)',screenText:['Titan oxit (28.23)'],tsx:template},['HS 28.23']),template.replace('`HS ${code}`','`${code}`'));
 mode='attribute';const attribute='function Label(p){return <div>{p.text}</div>}export default function Scene(){return <Label text="Unsupported label"/>}';
 assert.ok((await correctSceneText({...scene,line:'Nội dung "đã duyệt"',screenText:[],tsx:attribute},['Unsupported label'])).includes('text={"Nội dung \\"đã duyệt\\""}'));
 mode='fallback';assert.equal(await correctSceneText(scene,['Computed wording needs correction']),tsx.replace('Rút ngắn 60%','Nội dung đã duyệt'));await assert.rejects(access(attached));
 mode='qualifier';
 const panelSource='export default function Scene(){return <section style={{margin:13}}><aside></aside><p>Được miễn thuế</p><b>Miễn hoàn toàn</b></section>}';
 const qualifierFixed=await correctSceneText({...scene,line:'Được miễn thuế nếu có giấy xác nhận',screenText:['Được miễn thuế nếu có giấy xác nhận'],tsx:panelSource},['Nhãn "Miễn hoàn toàn" và phần "Được miễn thuế" thiếu điều kiện "nếu có giấy xác nhận"']);
 assert.equal(qualifierFixed,panelSource.replace('<aside></aside>','<aside>nếu có giấy xác nhận</aside>').replace('Miễn hoàn toàn',''));
 mode='fallback';
 const splitOld={sceneId:'split',line:'',source:null,screenText:['Áp dụng cho mọi doanh nghiệp'],tsx:'export default function Scene(){return <div><span>Áp dụng cho</span><span>mọi doanh nghiệp</span></div>}'};
 const splitNew={...splitOld,screenText:['Chỉ áp dụng doanh nghiệp nhỏ']};
 const patchedSplit=await updateApprovedWording(splitOld,splitNew);
 assert.ok(patchedSplit.includes('Chỉ áp dụng doanh nghiệp nhỏ')&&!patchedSplit.includes('mọi doanh nghiệp'),'equal-length wording update with split JSX spans falls back to patch without losing words');
 mode='chat';
 const hookTsx='export default function Scene(){return <div style={{filter:"blur(4px)"}}>7 bước kiểm tra</div>}';
 const neighborTsx='export default function Scene(){return <div style={{filter:"blur(4px)"}}>{String("Cảnh tiếp theo")}</div>}';
 const keep={id:'keep',scene:'keep',start:16,duration:8,offset:0,label:'Untouched'};
 const timeline:TimelineState={channel:'TikTok',format:'video',template:'auto',width:1080,height:1920,fps:30,color:'#000000',tracks:{visual:[
  {id:'neighbor',scene:'neighbor',start:0,duration:8,offset:0,label:'Neighbor',tsx:neighborTsx},
  {id:'hook',scene:'hook',start:8,duration:8,offset:0,label:'Hook',tsx:hookTsx},keep],voice:[],music:[],text:[]}};
 const draft={format:'video',channel:'TikTok',state:{},sources:[],plan:{facts:[],scenes:[
  {sceneId:'neighbor',line:'',source:null,screenText:['Cảnh tiếp theo']},
  {sceneId:'hook',line:'',source:null,screenText:['7 bước kiểm tra']},
 ]}} as unknown as Detail;
 const work:import('../src/services/chatEdit').TimelineEditWork={input:'fixture',scenes:{}};
 let durable=structuredClone(work);
 const instruction='Làm nét các ảnh';
 await assert.rejects(editFixture(draft,timeline,'Caption',instruction,'hook',{work,save:async()=>{durable=structuredClone(work);}}),/interrupted hook/);
 const recovered=await editFixture(draft,timeline,'Caption',instruction,'hook',{work:durable,save:async()=>{}});
 assert.equal(editCalls,1);assert.equal(neighborAudits,1);
 assert.deepEqual(recovered.timeline.tracks.visual[2],keep);
 assert.equal(recovered.timeline.tracks.visual[0].tsx,neighborTsx.replace('blur(4px)','blur(0px)'));
 assert.equal(recovered.timeline.tracks.visual[1].tsx,hookTsx.replace('blur(4px)','blur(0px)').replace('</div>','<b></b></div>'));
 assert.equal(recovered.caption,'Caption');
 console.log('PASS chat edit keeps the original proposal and passed scene after interruption; removes only the unsupported phone label and preserves the image edit.');
 mode='image';
 const filename='check-image-edit-'+crypto.randomUUID()+'.png',original=path.join(storage,'uploads',filename);
 const media='/media/uploads/'+filename;
 try{
  await writeFile(original,'fixture original image',{flag:'wx'});
  timeline.tracks.visual[1].media=media;
  draft.state.request={imageScenes:['hook']};
  draft.sources=[{kind:'image',media,label:'Original image'}] as Detail['sources'];
  const focused=await editFixture(draft,timeline,'Caption unchanged',instruction,'hook');
  assert.equal(focused.timeline.tracks.visual[0].tsx,neighborTsx);
  assert.equal(focused.timeline.tracks.visual[1].tsx,hookTsx.replace('blur(4px)','blur(0px)'));
  assert.deepEqual(focused.timeline.tracks.visual[2],keep);
  assert.equal(focused.caption,'Caption unchanged');
  console.log('PASS focused image edit receives only the selected scene and original image asset.');
  const largeScene='import {Img as SourceImage} from "remotion";\n'+
   '/* '+'.'.repeat(8000)+'FK_EXCLUDED'+'.'.repeat(8000)+' */\n'+
   'export default function Scene({mediaUrl}){\nreturn <div><SourceImage src={mediaUrl} /></div>;\n}';
  timeline.tracks.visual[1].tsx=largeScene;
  mode='image-outside';
  await assert.rejects(editFixture(draft,timeline,'Caption unchanged',instruction,'hook'),/ngoài các đoạn ảnh/);
  mode='image-compact';
  const excerptEdit=await editFixture(draft,timeline,'Caption unchanged',instruction,'hook');
  assert.equal(excerptEdit.timeline.tracks.visual[1].tsx,largeScene.replace('<SourceImage src={mediaUrl} />','<span>7 bước kiểm tra</span>'));
  assert.deepEqual(excerptEdit.timeline.tracks.visual[2],keep);
  console.log('PASS image edit reads exact local excerpts, rejects edits outside them and preserves the rest of the TSX.');
 }finally{await unlink(original);}
 console.log('PASS literal-ID correction preserves animation bytes; unapproved words/unknown IDs rejected; template prefixes and quoted JSX attributes compile; complex fallback reads a real TSX file and removes it.');
}finally{await db.end();}
