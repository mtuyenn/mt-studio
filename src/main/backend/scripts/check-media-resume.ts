import assert from 'node:assert/strict';
import type {Detail,Plan} from '../../../shared/types';
import {defaultSettings} from '../src/models/studio';
import {stepKey} from '../src/services/pipelineInputs';
import {video} from '../src/services/video';
import {post} from '../src/services/post';
import {validate} from '../src/services/validate';

const tsx='export default function Scene(){return <div style={{background:"linear-gradient(red,blue)"}}/>}';
const plan:Plan={engine:'test',warning:'',angle:'',caption:'',facts:[],price:'',cta:'',musicMood:'none',
 scenes:[{sceneId:'first',line:'',source:null,tsx,background:'Gradient with moving light'},{sceneId:'second',line:'',source:null,tsx,background:'#112244'}]};
const draft:Detail={id:'test',format:'video',channel:'TikTok',template:'auto',created:'',status:'failed',stage:'media',
 progress:65,error:null,events:[],sources:[],output:null,published:null,publishing:null,export_path:null,
 brand:defaultSettings,skill:null,plan,state:{copy:{title:'Saved'},story:{scenes:plan.scenes},evidence:{facts:[]}}};

const timeline=validate(await video(draft.brand,draft.channel,draft.template,plan,[],async()=>{}),draft);
assert.deepEqual(timeline.tracks.visual.map(c=>[c.background,c.tsx]),[[draft.brand.color,tsx],['#112244',tsx]]);
const poster=validate(await post(draft.brand,draft.channel,draft.template,plan,[]),{...draft,format:'post'});
assert.equal(poster.tracks.visual[0].background,draft.brand.color);
assert.equal(poster.tracks.visual[0].tsx,tsx);

const changedMusic={...draft,plan:{...plan,musicMood:'upbeat' as const}};
for(const stage of ['evidence','creative','qa','art']){
 assert.equal(await stepKey(draft,stage),await stepKey(changedMusic,stage),stage);
}
assert.notEqual(await stepKey(draft,'media'),await stepKey(changedMusic,'media'));
const changedCaption={...draft,state:{...draft.state,copy:{title:'Revised'}}};
assert.notEqual(await stepKey(draft,'qa'),await stepKey(changedCaption,'qa'));
assert.equal(await stepKey(draft,'art'),await stepKey(changedCaption,'art'));
const newArt=structuredClone(draft);
newArt.plan!.scenes[0].tsx+=' ';
assert.equal(await stepKey(draft,'art'),await stepKey(newArt,'art'));
assert.notEqual(await stepKey(draft,'media'),await stepKey(newArt,'media'));
console.log('PASS saved scene code and wrapper colors, media-only retry, targeted QA and art dependencies');
