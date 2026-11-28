"""Read-only old pilot analysis: decoded AAC, source PCM correlation and frames.

Waveform placement is measured. ASR words and pixel-presence thresholds remain
explicitly separate estimates/proxies, not certified lexical timestamps.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import wave

import numpy as np
from scipy.signal import butter, correlate, resample_poly, sosfiltfilt

ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / "storage/l4-voiced-pilot/offline-repair"
FFMPEG = Path(os.environ.get("FFMPEG_DIR", str(Path(os.environ["LOCALAPPDATA"]) / "MocStudio/tools/ffmpeg-8.1-lgpl/ffmpeg-n8.1-latest-win64-lgpl-8.1/bin"))) / "ffmpeg.exe"
RATE = 16000


def run(args):
    return subprocess.run([str(FFMPEG), "-v", "error", "-y", *map(str, args)], check=True, capture_output=True).stdout


def load(file):
    with wave.open(str(file), "rb") as w:
        rate = w.getframerate()
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").reshape(-1, w.getnchannels()).mean(axis=1) / 32768
    divisor = math.gcd(rate, RATE)
    return resample_poly(pcm, RATE // divisor, rate // divisor) if rate != RATE else pcm


def save(file, pcm):
    with wave.open(str(file), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes())


def main():
    OUT.mkdir(exist_ok=True)
    d = json.loads((ROOT / "storage/l4-voiced-pilot/live-resume/observed-terminal.json").read_text(encoding="utf-8"))["detail"]
    cut = d["state"]["currentcut"]
    file = Path(cut["file"])
    assert hashlib.sha256(file.read_bytes()).hexdigest() == cut["encodedHash"]
    mix_file = OUT / "original-decoded-aac.wav"
    run(["-i", file, "-vn", "-ac", 1, "-ar", RATE, "-c:a", "pcm_s16le", mix_file])
    mix = load(mix_file)
    sos = butter(4, [180, 5000], btype="bandpass", fs=RATE, output="sos")
    filtered_mix = sosfiltfilt(sos, mix)
    report = {"originalFile": str(file), "originalHash": cut["encodedHash"], "decodedAAC": str(mix_file),
              "decodedHash": hashlib.sha256(mix_file.read_bytes()).hexdigest(), "sampleRate": RATE,
              "placementMethod": "Normalized waveform cross-correlation, bandpass180-5000Hz, three independent source windows within +/-300ms of authored placement; sample quantization 1/16000s. This locates the source waveform, NOT words.",
              "waveformPlacements": [], "visualPresence": [], "limitations": ["No human listening", "ASR estimates do not certify internal words", "Pixel presence is a photometric proxy; inspect saved adjacent frames"]}
    for v in cut["timeline"]["tracks"]["voice"]:
        source_file = ROOT / "storage" / v["media"].removeprefix("/media/")
        source = sosfiltfilt(sos, load(source_file))
        seconds = len(source) / RATE
        template_starts = [.3, max(.3, seconds / 2 - .6), max(.3, seconds - 1.6)]
        matches = []
        for t in template_starts:
            template = source[round(t*RATE):round((t+1.0)*RATE)]
            nominal = v["start"] / 30 + t
            left = max(0, round((nominal-.3)*RATE))
            region = filtered_mix[left:round((nominal+1.3)*RATE)]
            dots = correlate(region, template, mode="valid", method="fft")
            energies = np.convolve(region*region, np.ones(len(template)), mode="valid")
            scores = dots / np.sqrt(np.maximum(energies*np.sum(template*template), 1e-20))
            at = int(np.argmax(scores))
            matches.append({"sourceWindowStartSeconds": t, "mixWindowStartSeconds": (left+at)/RATE,
                            "sourceOriginSeconds": (left+at)/RATE-t, "correlation": float(scores[at])})
        origins = [m["sourceOriginSeconds"] for m in matches]
        spread_ms = (max(origins)-min(origins))*1000
        report["waveformPlacements"].append({"scene": v["scene"], "sourceMedia": v["media"],
            "sourceHash": hashlib.sha256(source_file.read_bytes()).hexdigest(), "authoredStartSeconds": v["start"]/30,
            "matches": matches, "windowAgreementMs": spread_ms,
            "supported": min(m["correlation"] for m in matches) > .85 and spread_ms < 5,
            "measuredSourceOriginSeconds": float(np.median(origins))})
    # Full-frame decoded pixels, no Remotion rerender. Scene2 only (343 frames).
    raw = run(["-i", file, "-vf", "select=between(n\\,360\\,702),format=gray", "-fps_mode", "vfr", "-f", "rawvideo", "pipe:1"])
    frames = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 640, 360)
    assert len(frames) == 343
    regions = {"state03": [5, 122, 345, 145], "state06": [5, 293, 345, 155], "date": [15, 464, 330, 65]}
    chosen = {360, 429, 437, 541, 549, 557, 686, 694, 701, 702, 703}
    for name, (x,y,w,h) in regions.items():
        crop = frames[:,y:y+h,x:x+w].astype(float)
        delta = np.abs(crop-crop[0])
        counts = (delta>30).sum(axis=(1,2))
        thresholds = {}
        for n in [20, 80]:
            hits = np.flatnonzero(counts > n)
            first = int(hits[0])+360 if len(hits) else None
            thresholds[str(n)] = first
            if first:
                chosen.update([first-1, first, first+1])
        plateau = float(np.median(counts[-10:]))
        report["visualPresence"].append({"element": name, "roi": [x,y,w,h], "threshold": "absolute luma difference >30 from scene2 first frame", "firstFramesAtPixelCount": thresholds, "lateReferenceCount": plateau,
            "note": "ROI pixel presence, not text recognition or exact subjective readability", "counts": [int(n) for n in counts]})
    out_pattern = OUT / "original-frame-%04d.png"
    select = "select=" + "+".join(f"eq(n\\,{f})" for f in sorted(chosen))
    run(["-i", file, "-vf", select, "-fps_mode", "vfr", "-start_number", 0, out_pattern])
    report["decodedFrameFiles"] = [{"frame": f, "seconds": f/30, "file": str(OUT/f"original-frame-{i:04d}.png")} for i, f in enumerate(sorted(chosen))]
    # Persist measured results before the slower independent ASR experiment.
    (OUT / "original-measurements.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Measured waveform placement and actual decoded scene2 pixel presence", flush=True)
    retained = Path(os.environ["TEMP"]) / "marketing-studio-l2-evidence"
    sys.path.insert(0, str(retained/"asr-deps"))
    from faster_whisper import WhisperModel
    model = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4,
                         download_root=str(retained/"asr-model"), local_files_only=True)
    segments, _ = model.transcribe(mix.astype(np.float32), language="vi", beam_size=5, word_timestamps=True, condition_on_previous_text=False)
    report["aacASREstimates"] = [{"text": s.text, "start": s.start, "end": s.end,
        "words": [{"word": w.word, "start": w.start, "end": w.end, "probability": w.probability, "provenance": "estimate"} for w in s.words]} for s in segments]
    for name, start, end in [("scene2",12,703/30), ("scene4",953/30,1256/30)]:
        save(OUT/("original-aac-"+name+".wav"), mix[round(start*RATE):round(end*RATE)])
    (OUT / "original-measurements.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Saved actual AAC ASR estimates (never promoted to verified words)", flush=True)


if __name__ == "__main__":
    main()
