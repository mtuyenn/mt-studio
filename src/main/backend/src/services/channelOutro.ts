import {existsSync} from 'node:fs';
import path from 'node:path';
import {storage} from '../config/db';
import {defaultChannelProfile,type Brand,type ChannelProfile,type Clip,type TimelineState} from '../../../../shared/types';
import {voice} from './voice';
import {outroFrames} from './videoLength';
import {compileScene} from './sceneCode';

export const channelOutroScene = 'channel-outro';
const asset = 'follow-chuyen-doi-so-viet-06295a98f763389a9a60';

export function configureChannelProfile(profile:ChannelProfile|null|undefined) {
  if (!profile || profile.preset==='custom' || profile.outro || profile.name.normalize('NFC').trim().toLocaleLowerCase('vi') !== defaultChannelProfile.name.toLocaleLowerCase('vi')) return profile;
  const outro = {
    media: '/media/templates/' + asset + '.mp4',
    audio: '/media/music/' + asset + '.wav',
    frames: 93,
    narration: channelOutroNarration(profile),
    // Frame 78 shows the settled follow state, before the original fades to black.
    holdFrame: 78,
  };
  for (const media of [outro.media, outro.audio]) {
    if (!existsSync(path.join(storage, media.slice(7)))) throw Error('Thiếu clip follow của kênh ' + profile.name);
  }
  return {...profile, outro};
}

export function channelOutroNarration(profile:ChannelProfile) {
  const topic = profile.topic === defaultChannelProfile.topic ? 'chuyển đổi số' : profile.topic.trim();
  return `Nhớ thả tim và theo dõi ${profile.name} để xem thêm những video thú vị${topic ? ' về ' + topic : ''} nhé!`;
}

export async function appendChannelOutro(t:TimelineState, profile:ChannelProfile|null|undefined, brand:Brand) {
  if (t.format !== 'video' || !profile?.outro) return t;
  const outro = profile.outro;
  const previous = Object.fromEntries(Object.entries(t.tracks).map(([track, clips]) => [track, clips.find(c => c.scene === channelOutroScene)]));
  for (const track of ['visual', 'voice', 'text', 'music'] as const) {
    t.tracks[track] = t.tracks[track].filter(c => c.scene !== channelOutroScene);
  }
  // Background music may still extend through a previous outro after an edit.
  const body = [...t.tracks.visual, ...t.tracks.voice, ...t.tracks.text, ...t.tracks.music.filter(c => c.sfx)];
  const start = Math.max(0, ...body.map(c => c.start + c.duration));
  const line = outro.narration;
  const segment = await voice(line, brand);
  const length = outroFrames(outro.frames,segment.frames);
  const tsx = `import {Freeze,OffthreadVideo,useCurrentFrame} from 'remotion';
export default function Scene({mediaUrl}) {
  const frame = useCurrentFrame();
  return <Freeze frame={Math.min(frame, ${outro.holdFrame})}>
    <OffthreadVideo src={mediaUrl} muted style={{width:'100%',height:'100%',objectFit:'contain'}} />
  </Freeze>;
}`;
  const clip = (track:string):Pick<Clip,'id'|'scene'|'start'|'offset'> => ({
    id: previous[track]?.id || crypto.randomUUID(), scene: channelOutroScene, start, offset: 0,
  });
  t.tracks.visual.push({
    ...clip('visual'), label:'Follow · ' + profile.name, duration:length,
    media:outro.media, isVideo:true, fit:'contain', background:'#000000',
    tsx, code:await compileScene(tsx), text:line, cues:segment.cues,
    speechFrames:segment.frames, motionFrames:segment.frames,
  });
  t.tracks.voice.push({
    ...clip('voice'), label:'Lời mời thả tim và theo dõi · ' + segment.voiceUsed,
    duration:segment.frames, sourceFrames:segment.frames,
    media:segment.media, text:line, spoken:segment.spoken, volume:1,
  });
  if (outro.audio) t.tracks.music.push({
    ...clip('music'), label:'Âm thanh clip follow', duration:outro.frames,
    sourceFrames:outro.frames, media:outro.audio, sfx:true, volume:.25,
  });
  for (const music of t.tracks.music.filter(c => !c.sfx)) music.duration = Math.max(1, start + length - music.start);
  return t;
}
