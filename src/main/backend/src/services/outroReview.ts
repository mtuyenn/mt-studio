import type {ChannelProfile,TimelineState} from '../../../../shared/types';
import {channelOutroScene as sceneId} from './channelOutro';

/** Find a literal repeat before the backend adds the channel's spoken ending. */
export function repeatedOutroLine(narration:string,lines:string[]){
 const words=(text:string)=>text.normalize('NFC').toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const expected=words(narration);
 return expected?lines.findIndex(line=>(' '+words(line)+' ').includes(' '+expected+' ')):-1;
}

export function outroEvidence(t:TimelineState,profile?:ChannelProfile|null){
 const outro=profile?.outro;
 if(!outro||t.format!=='video')return;
 const visuals=t.tracks.visual.filter(c=>c.scene===sceneId);
 const voices=t.tracks.voice.filter(c=>c.scene===sceneId);
 const visual=visuals[0], voiceClip=voices[0];
 const issues:string[]=[];
 if(visuals.length!==1||visual?.media!==outro.media)issues.push('Phần kết cần đúng một clip follow đã chọn cho kênh.');
 if(voices.length!==1||voiceClip?.text!==outro.narration)issues.push('Lời đọc kết chưa khớp câu follow đã chọn cho kênh.');
 if(visual&&t.tracks.visual.some(c=>c.scene!==sceneId&&c.start+c.duration>visual.start))issues.push('Hình của phần nội dung còn kéo dài sang clip follow.');
 if(visual&&voiceClip&&(voiceClip.start!==visual.start||voiceClip.start+voiceClip.duration>visual.start+visual.duration))issues.push('Hình follow và lời đọc kết chưa khớp thời gian.');
 const body=t.tracks.voice.filter(c=>c.scene!==sceneId);
 const duplicate=repeatedOutroLine(outro.narration,body.map(c=>c.text||''));
 if(duplicate>=0)issues.push('Lời mời follow bị đọc thêm ở cảnh '+body[duplicate].scene+'.');
 return {issues,visualScene:sceneId,sourceMedia:outro.media,sourceFrames:outro.frames,holdFrame:outro.holdFrame,
  visualStart:visual?.start,visualFrames:visual?.duration,voiceStart:voiceClip?.start,voiceFrames:voiceClip?.duration,
  closingAudio:t.tracks.music.filter(c=>visual&&c.start+c.duration>visual.start).map(c=>({media:c.media,start:c.start,end:c.start+c.duration,sfx:!!c.sfx}))};
}
