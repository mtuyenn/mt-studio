"""Acoustic onset candidates from actual AAC minus voice/music-only reference."""
import json
from pathlib import Path
from importlib.util import spec_from_file_location,module_from_spec
import numpy as np
from scipy.signal import correlate
s=spec_from_file_location('m',Path(__file__).with_name('measure-tax-mix.py'));m=module_from_spec(s);s.loader.exec_module(m)
r=json.loads((m.OUT/'sfx-isolation-input.json').read_text(encoding='utf8'));mix=m.load(m.OUT/'window-decoded-aac.wav');base=m.load(r['withoutSfx']);n=min(len(mix),len(base));residual=mix[:n]-base[:n];results=[]
for i,c in enumerate(r['clips']):
 file=m.OUT/f'sfx-asset-{i}.wav';m.run(['-i',m.ROOT/'storage'/c['media'].removeprefix('/media/'),'-ac',1,'-ar',16000,'-c:a','pcm_s16le',file]);a=m.load(file);a=a[:min(len(a),3200)]
 scheduled=(c['start']-348)/30;left=max(0,round((scheduled-.05)*16000));region=residual[left:round((scheduled+.05)*16000)+len(a)]
 dots=correlate(region,a,mode='valid',method='fft');ss=np.concatenate(([0.],np.cumsum(region*region)));energy=ss[len(a):]-ss[:-len(a)];score=dots/np.sqrt(np.maximum(energy*np.sum(a*a),1e-20));p=int(np.argmax(score));actual=(left+p)/16000
 results.append({'phrase':c['cuePhrase'],'scheduledWindowSeconds':scheduled,'candidateAcousticWindowSeconds':actual,'candidateMinusScheduledMs':(actual-scheduled)*1000,'correlation':float(score[p]),'supportedAssetPlacement':float(score[p])>.75,'limitation':'Correlation of SFX asset against AAC residual, with compression and mix-subtraction error; not exact subjective audibility or speech-word timing'})
(m.OUT/'sfx-acoustic-check.json').write_text(json.dumps({'results':results,'sealedPacketUnchanged':True},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(results,ensure_ascii=True))
