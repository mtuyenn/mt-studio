"""Content corroboration of actual scoped AAC. All ASR times stay estimates."""
import json,os,sys
from pathlib import Path
from importlib.util import spec_from_file_location,module_from_spec
import numpy as np
s=spec_from_file_location('m',Path(__file__).with_name('measure-tax-mix.py'));m=module_from_spec(s);s.loader.exec_module(m)
retained=Path(os.environ['TEMP'])/'marketing-studio-l2-evidence';sys.path.insert(0,str(retained/'asr-deps'))
from faster_whisper import WhisperModel
model=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=4,download_root=str(retained/'asr-model'),local_files_only=True)
segments,_=model.transcribe(m.load(m.OUT/'window-decoded-aac.wav').astype(np.float32),language='vi',beam_size=5,word_timestamps=True,condition_on_previous_text=False)
result={'method':'Offline faster-whisper small on actual decoded scoped AAC, Vietnamese CPU/int8','humanListening':False,'wordTimingCertified':False,'segments':[{'text':s.text,'startEstimate':s.start,'endEstimate':s.end,'words':[{'word':w.word,'start':w.start,'end':w.end,'probability':w.probability,'provenance':'estimate'} for w in s.words]} for s in segments]}
(m.OUT/'window-asr-estimates.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
for s in result['segments']:print(s['startEstimate'],s['endEstimate'],s['text'],flush=True)
