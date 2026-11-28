import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile,access} from 'node:fs/promises';
import {db} from '../src/config/db';
let mode='valid',attached='';
mock.module('../src/services/agents/cli.ts',{exports:{model:'correction-fixture',ask:async(schema:any,_instruction:string,data:any,_photos:any,documents:string[]=[])=>{
 assert.equal('tsx' in data,false,'normal corrections must not transmit the entire escaped module');
 if(mode==='fallback'){assert.equal(documents.length,1);attached=documents[0];assert.equal(await readFile(attached,'utf8'),tsx);return schema.parse({replacements:[{search:'Rút ngắn 60%',replace:'Nội dung đã duyệt'}]});}
 assert.equal(JSON.stringify(data).includes('translateX'),false,'animation code is not part of the label-picker input');
 const node=mode==='template'?data.candidates.find((c:any)=>c.kind==='head'):data.candidates[0];
 return schema.parse({edits:[{nodeId:mode==='bad-id'?999:node.id,text:mode==='unapproved'?'HS 28.23':mode==='template'?'':mode==='attribute'?'Nội dung "đã duyệt"':'Nội dung đã duyệt'}]});
}}});
const {correctSceneText}=await import('../src/services/sceneCorrection');
const tsx="import {useCurrentFrame} from 'remotion';export default function Scene(){const f=useCurrentFrame();return <div style={{transform:`translateX(${f}px)`}}>Rút ngắn 60%</div>}";
try{
 const scene={sceneId:'test',line:'Nội dung đã duyệt',source:null,screenText:['Nội dung đã duyệt'],tsx};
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
 console.log('PASS literal-ID correction preserves animation bytes; unapproved words/unknown IDs rejected; template prefixes and quoted JSX attributes compile; complex fallback reads a real TSX file and removes it.');
}finally{await db.end();}
