import assert from 'node:assert/strict';
import {soundClips} from '../src/services/audio';
import {db} from '../src/config/db';
import {replaceVoice} from '../src/services/video';
import {estimatedCues,resolveCue,type NarrationCue} from '../../../shared/narration';
import type {TimelineState} from '../../../shared/types';
import {inclusiveDateIssues,conditionGroups,conditionIssues} from '../src/services/fidelity';

// Existing production seam: a multi-token phrase, including a spoken date,
// must schedule SFX at the same cue used by scene motion, not fallback seconds.
try {
 const cues=[{word:'ngày',at:30},{word:'hai',at:36},{word:'mươi',at:42},{word:'ba',at:48},{word:'tháng',at:54},{word:'mười',at:60}];
 const clips=await soundClips({line:'ngày hai mươi ba tháng mười',source:null,sounds:[{effect:'click',word:'23/10',at:9}]},100,400,cues);
 assert.equal(clips[0]?.start,136,'spoken Vietnamese date resolves across tokens');
 const measured:NarrationCue[]=[{word:'không',at:12,provenance:'native',granularity:'word'},{word:'phải',at:18,provenance:'native',granularity:'word'},{word:'nộp',at:24,provenance:'native',granularity:'word'},{word:'hồ',at:30,provenance:'native',granularity:'word'},{word:'sơ',at:36,provenance:'native',granularity:'word'}];
 assert.equal(resolveCue(measured,'không phải nộp hồ sơ')?.at,12);assert.equal(resolveCue(measured,'không phải nộp hồ sơ')?.provenance,'native');
 assert.equal(resolveCue(estimatedCues('không phải nộp hồ sơ',90),'nộp hồ sơ')?.provenance,'estimate');
 const sentence:NarrationCue[]=[{word:'không phải nộp hồ sơ',at:10,end:80,provenance:'verified-anchor',granularity:'sentence',evidence:'scoped test anchor'}];
 assert.equal(resolveCue(sentence,'không phải nộp hồ sơ')?.provenance,'verified-anchor');assert.equal(resolveCue(sentence,'nộp hồ sơ')?.provenance,'estimate');
 assert.equal(resolveCue([{word:'mười',at:8},{word:'lăm',at:12}],'15')?.at,8);assert.equal(resolveCue([{word:'nộp',at:5}],'nộ'),undefined);
 assert.equal(resolveCue([{word:'23/10',at:9,provenance:'native',granularity:'word'}],'tháng mười')?.provenance,'estimate','a date-token start cannot measure a subphrase inside it');
 assert.equal(resolveCue([{word:'hồ',at:5,provenance:'native',granularity:'word'},{word:'sơ',at:9,provenance:'verified-anchor',granularity:'word'}],'hồ sơ')?.provenance,'estimate','mixed evidence must not invent an audio-alignment provenance');
 const source=[{id:51,extracted:'Nộp hồ sơ chậm nhất hết ngày 30/6/2028. Tính đến hết ngày 23/10/2026.'}];
 assert.equal(inclusiveDateIssues(source,{}, {scenes:[{line:'Nộp chậm nhất trước ngày 30/6/2028.'}]}).length,1);
 assert.equal(inclusiveDateIssues(source,{caption:'Trước 23/10/2026'},{}).length,1);
 assert.equal(inclusiveDateIssues(source,{caption:'Hạn chót 30/6/2028'},{}).length,0);
 assert.equal(inclusiveDateIssues([{id:1,extracted:'Phát sinh trước ngày 01/01/2017'}],{caption:'Phát sinh trước ngày 01/01/2017'},{}).length,0);
 const groups=conditionGroups([{id:51,extracted:'XÓA TIỀN CHẬM NỘP KHÁC\nĐÁP ỨNG ĐỦ 03 ĐIỀU KIỆN\n1 Nộp đủ nợ gốc\n2 Nộp hồ sơ hợp lệ\n3 Không thuộc Khoản 2 Điều 4'}]);assert.equal(groups[0].conditions.length,3);
 const coverage=[{source:51,scope:groups[0].scope,applies:true,scopeClaim:'Cần nộp gốc và hồ sơ.',items:[{index:1,representedBy:['nộp gốc']},{index:2,representedBy:['hồ sơ']},{index:3,representedBy:[]}]}];
 assert.equal(conditionIssues(groups,coverage,['Cần nộp gốc và hồ sơ.']).length,1,'two supported steps cannot certify all three source conditions');
 coverage[0].items[2].representedBy=['Không thuộc Khoản 2 Điều 4'];assert.equal(conditionIssues(groups,coverage,['Cần nộp gốc và hồ sơ. Không thuộc Khoản 2 Điều 4']).length,0);
 assert.throws(()=>conditionIssues(groups,coverage,['Cần nộp gốc và hồ sơ.']),/not a verbatim/);
 const t:TimelineState={fps:30,width:1080,height:1920,format:'video',channel:'TikTok',template:'auto',color:'#111522',tracks:{visual:[1,2,3].map(i=>({id:'v'+i,scene:'scene-'+i,label:'scene',start:(i-1)*100,duration:100,offset:0,code:'unchanged checked code'})),voice:[{id:'voice2',scene:'scene-2',label:'voice',start:100,duration:90,offset:0,media:'/media/voice/old.wav'}],text:[],music:[{id:'fx2',scene:'scene-2',label:'fx',start:140,duration:12,sourceFrames:12,offset:0,sfx:true,cuePhrase:'hồ sơ',cueFallback:40},{id:'score',scene:'score',label:'score',start:0,duration:300,offset:0}]}};
 const first=structuredClone(t.tracks.visual[0]);
 replaceVoice(t,'voice2','hồ sơ',{frames:180,spoken:'hồ sơ',voiceUsed:'fixture',media:'/media/voice/new.wav',cues:[{word:'hồ',at:90,provenance:'native',granularity:'word'},{word:'sơ',at:100,provenance:'native',granularity:'word'}]});
 assert.deepEqual(t.tracks.visual[0],first);assert.equal(t.tracks.visual[2].start,288);assert.equal(t.tracks.music.find(c=>c.id==='fx2')?.start,190);assert.equal(t.tracks.music.find(c=>c.id==='score')?.duration,388);assert.equal(t.tracks.visual[1].code,'unchanged checked code');assert.equal(t.tracks.visual[1].cues?.[0].at,90);
 console.log('PASS shared phrases, Vietnamese dates/numbers, measured versus estimated anchors and scene-2 voice growth/SFX/downstream retiming');
} finally {await db.end();}
