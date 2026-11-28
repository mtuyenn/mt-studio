import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {renderMedia,selectComposition} from '@remotion/renderer';
import {db,storage,origin} from '../src/config/db';
import {compileScene} from '../src/services/sceneCode';
import {replaceVoice} from '../src/services/video';
import {soundClips} from '../src/services/audio';
import {compositionBundle,rendererKey} from '../src/services/render';
import {renderResources} from '../src/services/renderRanges';
import {ffmpeg,ffprobe,run} from '../src/config/media';
import {fingerprint,fileIdentity,mediaIdentity} from '../src/services/artifacts';
import {resolveCue} from '../../../shared/narration';
const root=path.join(storage,'l4-voiced-pilot/offline-repair');
try{
 const d=JSON.parse(await readFile(path.join(storage,'l4-voiced-pilot/live-resume/observed-terminal.json'),'utf8')).detail;
 const prepared=JSON.parse(await readFile(path.join(root,'prepared-voices.json'),'utf8'));
 const scene=prepared.prepared.find(s=>s.sceneId==='scene-2');assert.ok(scene?.segment,'Prepare scene2 voice first');
 const old=d.state.currentcut.timeline,t=structuredClone(old),oldVoice=t.tracks.voice.find(c=>c.scene==='scene-2');
 const untouched=old.tracks.visual.find(c=>c.scene==='scene-3');
 replaceVoice(t,oldVoice.id,scene.spoken,scene.segment);
 const clip=t.tracks.visual.find(c=>c.scene==='scene-2');clip.tsx=await readFile(path.join(root,'scene-2-proposed.tsx'),'utf8');clip.code=await compileScene(clip.tsx);clip.sounds=scene.utterances.map((word,i)=>({effect:i===2?'pop':'click',at:0,word,volume:.15}));
 t.tracks.music=t.tracks.music.filter(c=>!(c.scene==='scene-2'&&c.sfx));const fx=await soundClips({line:scene.spoken,source:51,sounds:clip.sounds},clip.start,clip.duration,scene.segment.cues);t.tracks.music.push(...fx.map(c=>({...c,scene:'scene-2'})));
 for(const sound of fx){const cue=resolveCue(scene.segment.cues,sound.cuePhrase)!;assert.equal(cue.provenance,'verified-anchor');assert.equal(sound.start,clip.start+cue.at);assert.equal(cue.audioHash,scene.sha256);}
 assert.equal(resolveCue(scene.segment.cues,'23/10/2026')?.provenance,'estimate');
 const following=t.tracks.visual.find(c=>c.scene==='scene-3');assert.equal(following.code,untouched.code);assert.equal(following.tsx,untouched.tsx);assert.equal(t.tracks.voice.find(c=>c.scene==='scene-3').media,old.tracks.voice.find(c=>c.scene==='scene-3').media);
 const serveUrl=await compositionBundle(),inputProps={timeline:t,api:origin},composition=await selectComposition({serveUrl,id:'Studio',inputProps});
 const calls=[];const render=async opts=>{calls.push({codec:opts.codec,frameRange:opts.frameRange,muted:opts.muted});return renderMedia(opts);};
 const sceneVideo=path.join(root,'scene2-only.mp4'),audio=path.join(root,'window-mix.wav');
 const inputKey=fingerprint({t,renderer:await rendererKey(),resources:await renderResources(),media:await mediaIdentity(t)}),stageFile=path.join(root,'window-render-stage.json');let cached=false;
 try{const saved=JSON.parse(await readFile(stageFile,'utf8'));cached=saved.inputKey===inputKey&&saved.videoHash===await fileIdentity(sceneVideo)&&saved.audioHash===await fileIdentity(audio);if(cached)calls.push(...saved.calls);}catch{}
 if(!cached){await render({serveUrl,inputProps,composition,codec:'h264',muted:true,crf:30,scale:1/3,concurrency:2,outputLocation:sceneVideo,frameRange:[clip.start,following.start-1]});
 await render({serveUrl,inputProps,composition,codec:'wav',audioCodec:'pcm-16',enforceAudioTrack:true,concurrency:2,outputLocation:audio,frameRange:[clip.start-12,following.start+11]});
 await writeFile(stageFile,JSON.stringify({inputKey,videoHash:await fileIdentity(sceneVideo),audioHash:await fileIdentity(audio),calls},null,2));}
 const encoded=path.join(storage,'uploads','l4-tax-scene2-window-'+fingerprint({t,voice:scene.sha256}).slice(0,20)+'.mp4');
 const filter='[0:v]trim=start_frame=348:end_frame=360,setpts=PTS-STARTPTS[head];[0:v]trim=start_frame=703:end_frame=715,setpts=PTS-STARTPTS[tail];[head][1:v][tail]concat=n=3:v=1:a=0[v]';
 await run(ffmpeg,['-y','-v','error','-i',d.state.currentcut.file,'-i',sceneVideo,'-i',audio,'-filter_complex',filter,'-map','[v]','-map','2:a:0','-c:v','libopenh264','-b:v','3M','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-frames:v',String(clip.duration+24),'-t',String((clip.duration+24)/30),'-movflags','+faststart',encoded],{windowsHide:true,timeout:120000});
 const probe=JSON.parse((await run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',encoded],{windowsHide:true})).stdout);assert.equal(+probe.streams.find(s=>s.codec_type==='video').nb_frames,clip.duration+24);
 const receipt={draftId:d.id,unapplied:true,originalCutHash:d.state.currentcut.encodedHash,timeline:t,originalScene2:{start:360,end:702,duration:343},proposedScene2:{start:clip.start,end:following.start-1,duration:clip.duration,voice:scene.segment},followingScene3:{oldStart:703,newStart:following.start,codeUnchanged:true,voiceUnchanged:true,pixelsReusedFromOriginal:[703,714]},renderCalls:calls,encoded,media:'/media/uploads/'+path.basename(encoded),sha256:await fileIdentity(encoded),probe,cueChecks:fx.map(s=>({phrase:s.cuePhrase,absoluteFrame:s.start,windowFrame:s.start-348,timing:s.cueTiming})),limitations:['Scoped proposal only; no app revision or creative round written','Only scene2 H264 pixels evaluated by Remotion; original neighbor pixels decoded/reencoded, not repainted or freshly rendered','Audio remixed over the full scoped interval through the same Studio composition','Original neighboring scenes retain known independent factual defects; this window is not a final/full-cut approval','Utterance container starts include leading silence; internal word/date timings remain estimates']};
 await writeFile(path.join(root,'window-receipt.json'),JSON.stringify(receipt,null,2));console.log('PASS scoped real scene2 repair window',encoded,'frames',clip.duration+24,'only affected scene video rendered');
}finally{await db.end();}
