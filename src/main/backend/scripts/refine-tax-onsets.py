"""Correct the initial ROI overlap. Only decoded pixels, never word timing."""
import json
from pathlib import Path
import subprocess
import numpy as np
from importlib.util import spec_from_file_location, module_from_spec

spec = spec_from_file_location("measurement", Path(__file__).with_name("measure-tax-mix.py"))
m = module_from_spec(spec)
spec.loader.exec_module(m)
r = json.loads((m.OUT / "original-measurements.json").read_text(encoding="utf-8"))
raw = m.run(["-i", r["originalFile"], "-vf", "select=between(n\\,360\\,702),format=gray", "-fps_mode", "vfr", "-f", "rawvideo", "pipe:1"])
frames = np.frombuffer(raw, dtype=np.uint8).reshape(343,640,360)
regions = {"state03": [20,141,320,125], "state06": [20,315,320,110], "date": [25,480,310,33]}
result = {"originalHash": r["originalHash"], "correction": "Initial state03 ROI included the moving header/subtitle. Those earlier proxy starts are not element onsets. New ROIs exclude it; inspect adjacent decoded frames.", "elements": []}
for name, (x,y,w,h) in regions.items():
    crop = frames[:,y:y+h,x:x+w].astype(float)
    counts = (abs(crop-crop[0]) > 30).sum(axis=(1,2))
    firsts = {str(n): int(np.flatnonzero(counts>n)[0])+360 for n in [20,80]}
    last = int(firsts['80'])
    shots = []
    for f in sorted({last-1,last,last+1,702}):
        file = m.OUT/f"onset-frame-{f}.png"
        m.run(["-i",r["originalFile"],"-vf",f"select=eq(n\\,{f})","-frames:v",1,file])
        shots.append({"frame":f,"seconds":f/30,"file":str(file)})
    result["elements"].append({"element":name,"roi":[x,y,w,h],"firstPixelPresenceFrames":firsts,"method":"Luma difference >30 relative to scene2 start, threshold20/80 changed pixels. Presence proxy, not exact readability.","shots":shots})
(m.OUT/'visual-onsets.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(result,ensure_ascii=True))
