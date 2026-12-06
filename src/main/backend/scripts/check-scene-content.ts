import assert from 'node:assert/strict';
import {mock} from 'node:test';
import type {Plan} from '../../../shared/types';
let calls=0,lastCandidates:string[]=[],lastGuide='',lastData:any;
mock.module('../src/services/agents/cli.ts',{exports:{model:'fixture',ask:async(schema:any,_guide:string,data:any)=>{
 calls++;lastGuide=_guide;lastData=data;lastCandidates=data?.candidateStrings||[];return schema.parse({issues:['Fixture semantic review required']});
}}});
const {checkSceneContent,contentKey,reviewSceneCode}=await import('../src/services/sceneContent');
const {fixInlineSpacing,reuseInlineLabelAudit}=await import('../src/services/sceneCorrection');
const scene=(tsx:string,line='Thông tin tham khảo'):Plan['scenes'][number]=>({source:null,line,tsx,screenText:[]});
const sample={...scene('export default function S(){return <div><span>A_</span><span style={{padding:"2px 5px",marginLeft:2}}>B</span><span>.pdf</span></div>}'),screenText:['A_B.pdf']};
const findings=[{kind:'text',component:'foreground',reason:'Incorrect padding in A_B.pdf'}];
const fixed=fixInlineSpacing(sample,findings);
assert.ok(fixed?.includes('padding:"2px 0",marginLeft:0'));
assert.equal(fixInlineSpacing(sample,[...findings,{kind:'timing',reason:'early entrance'}]),undefined);
const audit={key:contentKey(sample),issues:[],pass:true},after={...sample,tsx:fixed};
assert.equal(reuseInlineLabelAudit(sample,after,audit,findings)?.key,contentKey(after));
assert.equal(reuseInlineLabelAudit(sample,after,{...audit,key:'stale'},findings),undefined);
assert.equal(reuseInlineLabelAudit(sample,{...after,tsx:fixed!.replace('>B<','>15%<')},audit,findings),undefined);
const compact=await reviewSceneCode('/*'+' decorative comment '.repeat(40)+'*/\n'+sample.tsx);
assert.ok(compact.includes('A_')&&compact.includes('.pdf')&&!compact.includes('decorative comment'));
const cases:[string,string?][]=[
 ['export default function Scene(){const rate=20*5;return <div>{rate}</div>}'],
 ['export default function Scene(){const item={color:"Miễn thuế 100%"};return <div>{item.color}</div>}'],
 ['export default function Scene(){return <svg><text>{[20,50].map(n=><tspan>{n}</tspan>)}</text></svg>}'],
 ['export default function Scene({value}){return <div>{value}</div>}'],
 ['export default function Scene(){return <div dangerouslySetInnerHTML={{__html:"Miễn thuế"}}/>}'],
 ['export default function Scene(){const item={n:1};item.n=50;return <div>{item.n}</div>}'],
 ['export default function Scene(){const item={n:1};const alias=item;alias.n=50;return <div>{item.n}</div>}'],
 ['export default function Scene(){const list=[1];list.push(50);return <div>{list.map(n=><p>{n}</p>)}</div>}'],
 ['export default function Scene(){return <input value="Miễn thuế 100%"/>}'],
 ['export default function Scene({props}){return <input {...props}/>}'],
 ['export default function Scene(){return <div>5%</div>}','Thuế suất 15%'],
 ['export default function Scene(){return <div><span>Khoản thu hộ</span><span>Không chịu thuế</span></div>}','Khoản thu hộ không thuộc diện không chịu thuế'],
 ['export default function Scene(){const unused="Không áp dụng cho hộ kinh doanh nhỏ";return <div>áp dụng cho hộ kinh doanh nhỏ</div>}','Không áp dụng cho hộ kinh doanh nhỏ'],
 ['function Unused(){return <p>Không áp dụng cho hộ kinh doanh nhỏ</p>}export default function Scene(){return <div>áp dụng cho hộ kinh doanh nhỏ</div>}','Không áp dụng cho hộ kinh doanh nhỏ'],
 ['export default function Scene(){return <div>áp dụng cho hộ kinh doanh nhỏ</div>;return <p>Không áp dụng cho hộ kinh doanh nhỏ</p>}','Không áp dụng cho hộ kinh doanh nhỏ'],
 ['export default function Scene(){return <div>Được miễn thuế</div>}','Được miễn thuế nếu có giấy xác nhận'],
 ['export default function Scene(){return <div>Thuế suất 15</div>}','Thuế suất 15%'],
 ['export default function Scene({flag}){return <div>{flag?<span>Không áp dụng cho hộ kinh doanh nhỏ</span>:<span>áp dụng cho hộ kinh doanh nhỏ</span>}</div>}','Không áp dụng cho hộ kinh doanh nhỏ'],
 ['function Badge(p:{label:string}){return <span>{p.label}</span>}export default function Scene(){return <Badge label="Giảm 90%"/>}'],
];
for(const [tsx,line] of cases){
 const before=calls;
 assert.equal((await checkSceneContent(scene(tsx,line))).pass,false,tsx);
 assert.ok(calls===before||calls===before+1,'literal defects can fail locally; unresolved values receive one semantic review');
}
for(const [tsx,line] of [cases[12],cases[15]]){
 const before=calls;const result=await checkSceneContent(scene(tsx,line));
 assert.equal(result.pass,false);assert.equal(calls,before,'statically proven loss of negation or condition is blocked without asking AI');
 assert.match(result.issues.join(' '),/phủ định|điều kiện/);
}
assert.ok(lastCandidates.includes('Giảm 90%'),'custom local component JSX props must be visible in candidateStrings');
const approved=scene('import {Reveal} from "@studio/video";export default function Scene(){const words=[{text:"CHÍNH SÁCH MỚI"},{text:"Điều kiện áp dụng"}];const style={display:"flex",flexDirection:"column",lineHeight:1.28};return <Reveal from={0}><div style={style}>{/* comment */}{words.map((item,i)=><p key={i}>{item.text}</p>)}</div></Reveal>}','Chính sách mới. Điều kiện áp dụng');
const before=calls;
for(const tsx of [
 'function Badge(p){return <span>{p.label}</span>}export default function Scene(){return <Badge label="Được miễn thuế"/>}',
 'function Badge({label}){return <span>{label}</span>}export default function Scene(){return <Badge label="Được miễn thuế"/>}',
 'function Badge(p){return <span>Được miễn thuế</span>}export default function Scene(){return <Badge label="Được miễn thuế nếu có giấy xác nhận"/>}',
]){
 assert.equal((await checkSceneContent(scene(tsx,'Được miễn thuế nếu có giấy xác nhận'))).pass,false);
 assert.equal(calls,before,'literal component props and unused props cannot conceal a missing condition');
}
assert.equal((await checkSceneContent(approved)).pass,true);
assert.equal(calls,before,'approved literal arrays and CSS remain local');
const splitNegation=scene('export default function Scene(){return <div><span>Không áp dụng cho</span><span>hộ kinh doanh nhỏ</span></div>}','Không áp dụng cho hộ kinh doanh nhỏ');
assert.equal((await checkSceneContent(splitNegation)).pass,true);
assert.equal(calls,before,'complete multi-line split of approved negation stays zero-call without nitpicking');
for(const tsx of [
 'export default function Scene(){return <div><span>Thuế suất 15</span><span>%</span></div>}',
 'export default function Scene(){return <div><span>Thuế suất</span><span>15</span><span>%</span></div>}',
]){
 assert.equal((await checkSceneContent(scene(tsx,'Thuế suất 15%'))).pass,true);
 assert.equal(calls,before,'a percentage split over JSX nodes keeps its complete numeric token and needs no model');
}
const numeric=scene('export default function Scene(){return <div>{[1,2].map(n=><p>{n}</p>)}</div>}','Mục 1 và mục 2');
assert.equal((await checkSceneContent(numeric)).pass,true);
assert.equal(calls,before);
console.log('PASS computed values, hidden object claims, numeric maps, unknown props and raw HTML require review; approved static maps/CSS retain zero-call path. AI responses are fixtures.');

const styling=scene('export default function Scene(){const decoration="58%";return <div style={{width:decoration}}>Chọn quyền phù hợp</div>}','Chọn quyền phù hợp');
const callsBeforeStyling=calls;
assert.equal((await checkSceneContent(styling)).pass,true);
assert.equal(calls,callsBeforeStyling,'a locally resolved CSS percentage is not a displayed financial rate');
const dynamic=scene('export default function Scene({rate}){return <div>{rate}%</div>}','Thuế suất 15%');
await checkSceneContent(dynamic);
assert.equal(calls,callsBeforeStyling+1,'unresolved text still receives an independent semantic check');
const requested=scene('export default function Scene(){return <table><tbody><tr><td>G</td><td>11 → 7</td></tr></tbody></table>}','Tìm thấy đường rẻ hơn');
const context={request:'Thêm bảng g/h và priority queue',evidence:[{id:1,source:1,region:'Executed trace',text:'After C expands, update g(G) from 11 to 7; h(G)=0; queue=[G:7]'}]};
const requestedResult=await checkSceneContent(requested,context);
assert.equal(requestedResult.pass,false,'requested labels still undergo independent factual review');
assert.deepEqual(lastData.context,context);
assert.match(lastGuide,/request.*authorize/i);
assert.match(lastGuide,/not factual truth/i);
assert.notEqual(contentKey(requested),contentKey(requested,context),'old narration-only audits cannot validate requested overlays');
assert.notEqual(contentKey(requested,context),contentKey(requested,{...context,evidence:[]}), 'evidence changes invalidate an audit');
console.log('PASS scene wording, qualifiers and source-backed requested overlays');
