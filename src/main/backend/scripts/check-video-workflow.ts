import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {requireSources} from '../src/services/agents/FactExtractorAgent';
import {sceneWords} from '../src/services/sceneContent';
import {sameVisualIdea,validateArtAssets} from '../src/services/creative';
import {compileScene} from '../src/services/sceneCode';
import {exportVersion} from '../src/services/render';
import {db} from '../src/config/db';
import {detail} from '../src/models/studio';
import {requireDependencies,stepKey} from '../src/services/pipelineInputs';
import {cueReviewFrames,reviewTiming} from '../src/services/frameSampling';
import type {Detail,Source,TimelineState} from '../../../shared/types';
import {renderTestFixture} from './review-fixture';
const fixture=await renderTestFixture();

try{
 const request={id:2,kind:'text',label:'Yêu cầu',media:null,extracted:'Hãy làm video',error:null,analysis:null} as Source;
 assert.throws(()=>requireSources([request,{...request,id:1,kind:'pdf',label:'unreadable.pdf',extracted:'',error:'cannot read'}]),/nguồn bắt buộc/);
 const foreground=`import {AbsoluteFill} from 'remotion';import {Title} from '@studio/video';export default function Scene(){return <AbsoluteFill style={{justifyContent:'center'}}><Title style={{color:'#102030'}}>Nội dung đã duyệt</Title></AbsoluteFill>}`;
 const invented=`export default function Scene(){return <div><b>Rút ngắn 60%</b><i>{'100%'}</i><span>{2027}</span></div>}`;
 assert.ok(sceneWords(invented).includes('Rút ngắn 60%'));assert.ok(sceneWords(invented).includes('100%'));assert.ok(sceneWords(invented).includes('2027'));
 const manyWords={id:'words',scene:'words',label:'words',start:0,duration:2100,offset:0,cues:Array.from({length:1000},(_,i)=>({word:i===750?'target':'word'+i,at:i*2,granularity:'word' as const})),tsx:'export default function Scene(){const at=cueFrame("target",0);return <div/>}',sounds:[{effect:'click' as const,at:5}]};
 const sampled=cueReviewFrames(manyWords);assert.ok(sampled.length<30,'a thousand word boundaries must not produce a giant unreadable contact sheet');assert.ok(sampled.includes(1500)&&sampled.includes(1492)&&sampled.includes(1508),'actual referenced late cue remains covered');assert.ok(sampled.includes(150),'SFX time remains covered');assert.equal(reviewTiming(manyWords).wordCueCount,1000);assert.equal(reviewTiming(manyWords).cues.length,0);
 assert.equal(sameVisualIdea({concept:'A',material:'paper',layout:'left',environment:'desk'},{concept:'B',material:'paper',layout:'left',environment:'desk'}),true);
 assert.equal(sameVisualIdea({concept:'A',material:'paper',layout:'left'},{concept:'B',material:'metal',layout:'cutaway'}),false);
 assert.throws(()=>validateArtAssets({sources:[]} as unknown as Detail,[{line:'',source:null,backdrop:{color:'#ffffff',opacity:1,blur:0,panY:0,svg:'<svg><script>alert(1)</script></svg>'}}]),/SVG/);
 // Exercise dependency admission with a real saved plan, without mutating it or
 // certifying its model judgement. No rendering/model call is needed to reject.
 const [fixtures]=await db.query<any[]>("SELECT d.id FROM drafts d JOIN jobs j ON j.draft_id=d.id WHERE d.format='video' AND j.status='done' AND j.plan IS NOT NULL AND EXISTS (SELECT 1 FROM sources s WHERE s.draft_id=d.id AND s.kind='pdf') ORDER BY d.created DESC LIMIT 1");
 assert.ok(fixtures[0],'Requires a completed PDF video as a read-only dependency fixture');
 const binding=structuredClone(await detail(fixtures[0].id));
 binding.state.request=undefined;binding.state.currentcut=undefined;binding.state.stepkeys={};
 for(const stage of ['evidence','creative','qa','art','media']){binding.state[stage]||=true;binding.state.stepkeys[stage]=await stepKey(binding,stage);}
 await requireDependencies(binding,'visual');
 const staleQA=structuredClone(binding);staleQA.state.stepkeys.qa='older-review';await assert.rejects(requireDependencies(staleQA,'media'),/bước qa/);
 const changedSource=structuredClone(binding);changedSource.sources[0].extracted+=' updated source';await assert.rejects(requireDependencies(changedSource,'art'),/bước evidence/);
 const changedBackground=structuredClone(binding);changedBackground.plan!.scenes[0].backdrop!.panY+=1;await assert.rejects(requireDependencies(changedBackground,'media'),/bước art/);
 const clip={id:'proof',scene:'scene',label:'scene',start:0,duration:8,offset:0,tsx:foreground,code:await compileScene(foreground),backdrop:{color:'#f5eee0',opacity:1,blur:0,panY:0,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><circle cx="300" cy="300" r="120" fill="#a85932"/></svg>'}};
 const timeline:TimelineState={fps:30,width:1080,height:1920,format:'video',channel:'TikTok',template:'auto',color:'#ffffff',tracks:{visual:[clip,{...clip,id:'second',scene:'second',start:8}],text:[],voice:[],music:[]}};
 const version={id:0,number:0,caption:'',timeline,approved:0,created:''};
 const original=await exportVersion(version,'rough',undefined,fixture.owner);
 timeline.tracks.visual[0].backdrop={...clip.backdrop,color:'#d0e0e8',svg:'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><path d="M0 0 L1080 1920" stroke="#304050" stroke-width="100"/></svg>'};
 const changed=await exportVersion(version,'rough',undefined,fixture.owner),receipt=JSON.parse(await readFile(changed+'.json','utf8'));
 assert.notEqual(original,changed);assert.equal(timeline.tracks.visual[0].tsx,foreground);assert.equal(receipt.ranges[0].reused,false);assert.equal(receipt.ranges[1].reused,true,'background edit must reuse unaffected scene raster');
 console.log('PASS unreadable PDF blocks; stale QA/source/art dependencies stop before render; invented labels extracted; material/layout identity checked; unsafe background rejected; actual Remotion render changes only background and reuses unaffected scene.');
}finally{try{await fixture.close();}finally{await db.end();}}
