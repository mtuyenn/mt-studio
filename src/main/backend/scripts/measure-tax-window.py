"""Verify actual offline AAC placement; never certify inner words from ASR."""
import json
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec
import numpy as np
from scipy.signal import butter, sosfiltfilt, correlate
spec=spec_from_file_location('measurement',Path(__file__).with_name('measure-tax-mix.py'));m=module_from_spec(spec);spec.loader.exec_module(m)
r=json.loads((m.OUT/'window-receipt.json').read_text(encoding='utf-8'))
decoded=m.OUT/'window-decoded-aac.wav';m.run(['-i',r['encoded'],'-vn','-ac',1,'-ar',16000,'-c:a','pcm_s16le',decoded])
source_file=m.ROOT/'storage'/r['proposedScene2']['voice']['media'].removeprefix('/media/')
pcm=m.load(source_file);mix=m.load(decoded);sos=butter(4,[180,5000],btype='bandpass',fs=16000,output='sos');a=sosfiltfilt(sos,pcm);b=sosfiltfilt(sos,mix)
matches=[]
for t in [.8,6.1,10.0]:
 template=a[round(t*16000):round((t+1)*16000)];left=round((.4+t-.2)*16000);region=b[left:round((.4+t+1.2)*16000)]
 dots=correlate(region,template,mode='valid',method='fft');squares=np.concatenate(([0.0],np.cumsum(region*region)));energy=squares[len(template):]-squares[:-len(template)];scores=dots/np.sqrt(np.maximum(energy*np.sum(template*template),1e-20));at=int(np.argmax(scores));origin=(left+at)/16000-t
 matches.append({'sourceWindowSeconds':t,'decodedWindowSeconds':(left+at)/16000,'sourceOriginSeconds':origin,'correlation':float(scores[at])})
assert all(w['correlation']>.85 and abs(w['sourceOriginSeconds']-.4)<.005 for w in matches)
activity=[]
for cue in r['proposedScene2']['voice']['cues']:
 start=round(cue['anchor']['startSample']/48000*16000);end=round(cue['anchor']['endSample']/48000*16000);part=pcm[start:end];rms=[float(np.sqrt(np.mean(part[i:i+80]**2))) for i in range(0,len(part),80)]
 activity.append({'phrase':cue['word'],'containerSourceSeconds':cue['anchor']['startSample']/48000,'onsetRelativeSeconds':{str(th):next((i*.005 for i in range(len(rms)-2) if all(v>th for v in rms[i:i+3])),None) for th in [.002,.005]},'note':'Acoustic activity only, not a phonetic/word boundary'})
(m.OUT/'window-acoustic-check.json').write_text(json.dumps({'decodedAAC':str(decoded),'sourceWav':str(source_file),'method':'Three waveform windows,180-5000Hz,16000Hz normalized correlation; expected source origin0.4s in scoped window','matches':matches,'activity':activity,'nativeWordTimingClaim':False},ensure_ascii=False,indent=2),encoding='utf-8')
print('PASS actual decoded AAC carries new scene2 WAV at0.400s; all3 independent waveform windows agree')
