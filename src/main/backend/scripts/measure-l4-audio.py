"""Reuse the retained L2 offline ASR to measure this pilot's WAV evidence.

ASR word times are acoustic estimates, not forced alignment or human listening.
Unchanged WAV hashes reuse existing results. Never changes a draft or cue map.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import sys
import wave

ROOT = Path(__file__).resolve().parents[4]
EVIDENCE = ROOT / "storage" / "l4-voiced-pilot"
RETAINED = Path(os.environ["TEMP"]) / "marketing-studio-l2-evidence"
sys.path.insert(0, str(RETAINED / "asr-deps"))
import numpy as np
from scipy.signal import resample_poly
from faster_whisper import WhisperModel

draft = json.loads((EVIDENCE / "current.json").read_text(encoding="utf-8"))
timeline = (draft.get("output") or {}).get("timeline") or draft["state"].get("timeline")
if not timeline or not timeline["tracks"]["voice"]:
    raise RuntimeError("Pilot has no saved narration media yet")
receipt_file = EVIDENCE / "audio-evidence.json"
receipt = json.loads(receipt_file.read_text(encoding="utf-8")) if receipt_file.exists() else {
    "id": draft["id"], "model": "faster-whisper small / Vietnamese / CPU int8 / offline",
    "limitations": ["ASR word timestamps are acoustic estimates, not a forced-alignment guarantee", "No human listening claimed"], "voices": []}
cache = {v["sha256"]: v for v in receipt["voices"]}
model = None
for voice in timeline["tracks"]["voice"]:
    media = voice["media"]
    if not media.startswith("/media/voice/") or Path(media).name != media.removeprefix("/media/voice/"):
        raise ValueError("Invalid narration path")
    file = ROOT / "storage" / media.removeprefix("/media/")
    sha = hashlib.sha256(file.read_bytes()).hexdigest()
    if sha in cache:
        continue
    if model is None:
        model = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4,
                             download_root=str(RETAINED / "asr-model"), local_files_only=True)
    with wave.open(str(file), "rb") as wav:
        if wav.getsampwidth() != 2:
            raise ValueError("Expected PCM16 WAV")
        pcm = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32).reshape(-1, wav.getnchannels()).mean(axis=1) / 32768
        rate = wav.getframerate()
    divisor = math.gcd(rate, 16000)
    audio = resample_poly(pcm, 16000 // divisor, rate // divisor) if rate != 16000 else pcm
    segments, info = model.transcribe(audio, language="vi", beam_size=5, word_timestamps=True, condition_on_previous_text=False)
    measured = [{"start": s.start, "end": s.end, "text": s.text, "words": [{"word": w.word, "start": w.start, "end": w.end, "probability": w.probability} for w in s.words]} for s in segments]
    entry = {"scene": voice["scene"], "media": media, "sha256": sha, "script": voice.get("text"), "startFrame": voice["start"], "wavSeconds": len(pcm) / rate, "rms": float(np.sqrt(np.mean(pcm * pcm))), "recognized": measured}
    receipt["voices"].append(entry)
    receipt_file.write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
    print(voice["scene"], len(pcm) / rate, [s["text"] for s in measured], flush=True)
