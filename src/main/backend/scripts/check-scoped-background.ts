import assert from 'node:assert/strict';
import {applyTimelineEdit,requestTimelineEdit} from '../src/services/chatEdit';
import {validate} from '../src/services/validate';
import {checkSceneContent,contentKey} from '../src/services/sceneContent';
import {compileScene,insertUnderlay} from '../src/services/sceneCode';
import {outroEvidence} from '../src/services/outroReview';
import {appendChannelOutro,configureChannelProfile} from '../src/services/channelOutro';
import {QACriticAgent} from '../src/services/agents/QACriticAgent';
import {editReviewFrames} from '../src/services/reviewEvidence';
import {defaultSettings} from '../src/models/studio';
import {defaultChannelProfile,type TimelineState,type Detail} from '../../../shared/types';

const tsx=`import {AbsoluteFill,useCurrentFrame} from 'remotion';
export default function Scene(){
 const frame=useCurrentFrame();
 return <AbsoluteFill style={{background:'#112244'}}>
  {/* Existing foreground */}
  <div style={{position:'absolute',left:90,top:400,fontSize:80,color:'white',opacity:Math.min(1,(frame+1)/8)}}>Giữ nguyên tiêu đề</div>
 </AbsoluteFill>;
}`;
const body={id:'v1',scene:'body',start:12,duration:45,offset:0,label:'Body',tsx,code:await compileScene(tsx)};
const assembled:TimelineState={format:'video',width:1080,height:1920,channel:'TikTok',template:'auto',fps:30,color:'#112244',
 tracks:{visual:[body],voice:[],music:[],text:[{id:'tag',scene:'body',start:19,offset:0,duration:8,label:'Tag',text:'Sẵn có'}]}};
const profile=configureChannelProfile(defaultChannelProfile)!;
await appendChannelOutro(assembled,profile,defaultSettings);
const detail={format:assembled.format,channel:assembled.channel,channelProfile:profile,brand:defaultSettings,sources:[],state:{}} as unknown as Detail;
const t=validate(assembled,detail);
const anchor='{/* Existing foreground */}';
const jsx='<div style={{position:"absolute",inset:0,background:"radial-gradient(at top left,#436a77,transparent)"}}/>';
const instruction='Chỉ thêm lớp nền chìm chuyển động nhẹ ở cảnh body. Giữ nguyên toàn bộ hình và chữ cũ, giọng, âm thanh và thời điểm của từng clip.';
const patch=process.argv.includes('--model')?await requestTimelineEdit(detail,t,'Chú thích',instruction,'body'):{summary:'Thêm nền',edits:[{scene:'body',underlay:{before:anchor,jsx}}]};
assert.equal(patch.edits.length,1);assert.ok(patch.edits[0].underlay,'Expected an insert-only background edit');
const nextTsx=insertUnderlay(tsx,patch.edits[0].underlay!.before,patch.edits[0].underlay!.jsx);
const approved={sceneId:'body',line:'',source:null,screenText:['Giữ nguyên tiêu đề'],tsx:nextTsx};
detail.plan={scenes:[approved]} as Detail['plan'];
assert.equal((await checkSceneContent(approved)).pass,true);
const result=await applyTimelineEdit(detail,t,'Chú thích',patch,instruction,{body:{input:contentKey(approved),tsx:nextTsx}});
const edited=result.timeline.tracks.visual[0];
assert.equal(edited.tsx,insertUnderlay(tsx,patch.edits[0].underlay!.before,patch.edits[0].underlay!.jsx));
assert.deepEqual({...result.timeline,tracks:{...result.timeline.tracks,visual:[{...edited,tsx,code:body.code},...result.timeline.tracks.visual.slice(1)]}},t);
assert.equal(result.caption,'Chú thích');
assert.throws(()=>insertUnderlay(tsx,'style={{','<i/>'));
assert.throws(()=>insertUnderlay(tsx,'fontSize:80','<i/>'));
assert.throws(()=>insertUnderlay(tsx,anchor,'<i/>;someCall()'));
assert.deepEqual(outroEvidence(t,profile)?.issues,[]);
const bad=structuredClone(t);bad.tracks.voice.push({...bad.tracks.voice[0],scene:'body',id:'repeat'});bad.tracks.visual[1].start--;
assert.equal(outroEvidence(bad,profile)?.issues.length,3);
const duplicate=await QACriticAgent({format:'video',channelProfile:profile},{},{scenes:[{line:'Lời kết. '+profile.outro!.narration}]});
assert.equal(duplicate.pass,false);assert.match(duplicate.issues[0].reason,/Cảnh 1/);
const shifted=structuredClone(t);
shifted.tracks.visual[0].start+=5;
assert.deepEqual(editReviewFrames('Sửa ở 0:01',t,shifted),[35]);
assert.deepEqual(editReviewFrames('Lỗi ở giây thứ 1,5',t,shifted),[50]);
assert.deepEqual(editReviewFrames('Giữ cảnh dài 1 giây',t,shifted),[]);
assert.deepEqual(editReviewFrames('Sửa ở 0:49',t,shifted),[]);
console.log('PASS verified original TSX outside insertion, original foreground timing and audio, one prepared ending, duplicate detection and overlap detection');
