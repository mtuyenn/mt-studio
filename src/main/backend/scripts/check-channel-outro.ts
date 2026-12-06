import assert from 'node:assert/strict';
import {defaultChannelProfile,duration,type Plan,type TimelineState} from '../../../shared/types';
import {configureChannelProfile,appendChannelOutro} from '../src/services/channelOutro';
import {defaultSettings} from '../src/models/studio';
import {validate} from '../src/services/validate';
import {exportVersion} from '../src/services/render';
import {db} from '../src/config/db';
import {video} from '../src/services/video';
import {applyTimelineEdit} from '../src/services/chatEdit';
import {renderTestFixture} from './review-fixture';

try {
  const profile = configureChannelProfile(defaultChannelProfile)!;
  assert.ok(profile.outro);
  const timeline:TimelineState = {
    format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',
    tracks:{visual:[{id:'body',scene:'body',label:'Body fixture',start:0,duration:30,offset:0}],voice:[],text:[],music:[]},
  };
  await appendChannelOutro(timeline,profile,defaultSettings);
  const first = timeline.tracks.visual.at(-1)!;
  const narration = timeline.tracks.voice.at(-1)!;
  assert.equal(first.start,30);
  assert.equal(narration.text,'Nhớ thả tim và theo dõi Chuyển Đổi Số Việt để xem thêm những video thú vị về chuyển đổi số nhé!');
  assert.ok(first.duration >= narration.duration);
  assert.ok(first.duration >= profile.outro.frames);
  assert.ok(first.tsx?.includes('Math.min(frame, 78)'));
  await appendChannelOutro(timeline,profile,defaultSettings);
  assert.equal(timeline.tracks.visual.filter(c=>c.scene==='channel-outro').length,1);
  assert.equal(timeline.tracks.voice.filter(c=>c.scene==='channel-outro').length,1);
  assert.equal(timeline.tracks.music.filter(c=>c.scene==='channel-outro').length,1);
  assert.equal(timeline.tracks.visual.at(-1)!.id,first.id);
  assert.equal(timeline.tracks.visual.at(-1)!.start,30);
  validate(timeline,{format:'video',channel:'TikTok'} as Parameters<typeof validate>[1]);
  const plan:Plan = {engine:'fixture',warning:'',angle:'',caption:'',facts:[],price:'',cta:'',musicMood:'none',scenes:[{sceneId:'body',line:'',source:null,durationSeconds:1}]};
  const assembled = await video(defaultSettings,'TikTok','auto',plan,[],async()=>{},profile);
  assert.equal(assembled.tracks.visual.at(-1)!.scene,'channel-outro');
  const edited = await applyTimelineEdit({format:'video',channel:'TikTok',channelProfile:profile,brand:defaultSettings} as Parameters<typeof applyTimelineEdit>[0],assembled,'',{summary:'fixture',edits:[{scene:'body',background:'#ffffff'}]},'Change body background',{});
  assert.equal(edited.timeline.tracks.visual.filter(c=>c.scene==='channel-outro').length,1);
  assert.equal(edited.timeline.tracks.voice.at(-1)!.text,profile.outro.narration);
  const other = await video(defaultSettings,'TikTok','auto',plan,[],async()=>{},configureChannelProfile({name:'Other channel',topic:''}));
  assert.equal(other.tracks.visual.length,1);
  console.log('PASS production video assembly, chat edits, and channel-specific selection');
  console.log('PASS original animation, exact narration, audio duration, and duplicate-free retry',duration(timeline),'frames');
  if (process.argv.includes('--render')) {
    const preview = structuredClone(timeline);
    for (const track of ['visual','voice','text','music'] as const) {
      preview.tracks[track] = preview.tracks[track].filter(c=>c.scene==='channel-outro');
      for (const clip of preview.tracks[track]) clip.start -= 30;
    }
    const fixture=await renderTestFixture();
    try{await exportVersion({id:0,number:0,caption:'Channel outro check',timeline:preview,approved:0,created:''},'final',undefined,fixture.owner);}
    finally{await fixture.close();}
  }
} finally {
  await db.end();
}
