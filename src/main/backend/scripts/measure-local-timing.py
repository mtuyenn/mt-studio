"""Scoped offline experiment. No server, draft writes, downloads or model installs.

Synthesis uses the installed VieNeu runtime; analysis uses the retained Whisper
runtime, including its acoustic cross-attention/DTW aligner (not transcript times).
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import wave

ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / "storage/l4-voiced-pilot/timing"
TEXTS = ["Cơ quan thuế hướng dẫn doanh nghiệp.", "Không phải nộp hồ sơ.",
         "Đến hết ngày ba mươi tháng sáu năm hai nghìn không trăm hai mươi tám."]


def wav_write(file, pcm, rate):
    with wave.open(str(file), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())


def synth():
    os.environ.update(HF_HOME=str(ROOT / "storage/models/huggingface"), HF_HUB_OFFLINE="1")
    import numpy as np
    from vieneu import Vieneu
    tts = Vieneu(backend="onnx", device="cpu", threads=4)
    from importlib.metadata import version
    receipt = {"runtime": {"vieneu": version("vieneu"), "onnxruntime": version("onnxruntime")}, "utterances": []}
    samples = []
    for i, text in enumerate(TEXTS):
        audio = np.asarray(tts.infer(text, voice="Hải Đăng", denoise=False), dtype=np.float32)
        pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2")
        file = OUT / f"utterance-{i}.wav"
        wav_write(file, pcm, tts.sample_rate)
        start = sum(len(a) for a in samples)
        receipt["utterances"].append({"text": text, "file": str(file), "startSample": start,
                                       "endSample": start + len(pcm), "sha256": hashlib.sha256(file.read_bytes()).hexdigest()})
        samples.extend([pcm, np.zeros(round(.4 * tts.sample_rate), dtype="<i2")])
    joined = OUT / "joined.wav"
    wav_write(joined, np.concatenate(samples), tts.sample_rate)
    receipt.update(file=str(joined), sampleRate=tts.sample_rate, sha256=hashlib.sha256(joined.read_bytes()).hexdigest())
    (OUT / "synth.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(receipt, ensure_ascii=True), flush=True)


def analyze(normal=False):
    import math
    retained = Path(os.environ["TEMP"]) / "marketing-studio-l2-evidence"
    sys.path.insert(0, str(retained / "asr-deps"))
    import numpy as np
    from scipy.signal import resample_poly
    from faster_whisper import WhisperModel
    from faster_whisper.tokenizer import Tokenizer
    from faster_whisper.audio import pad_or_trim
    from importlib.metadata import version
    receipt = json.loads((OUT / "synth.json").read_text(encoding="utf-8"))
    if normal:
        fixture = json.loads((OUT / "normal-result.json").read_text(encoding="utf-8"))
        evidence = fixture["result"]["timingEvidence"]
        with wave.open(fixture["file"], "rb") as w:
            raw = w.readframes(w.getnframes())
        receipt = {"file": fixture["file"], "sha256": fixture["audioHash"], "sampleRate": evidence["sampleRate"], "utterances": []}
        for i, u in enumerate(evidence["utterances"]):
            file = OUT / f"normal-container-{i}.wav"
            pcm = np.frombuffer(raw[u["startSample"]*2:u["endSample"]*2], dtype="<i2")
            wav_write(file, pcm, evidence["sampleRate"])
            receipt["utterances"].append({**u, "file": str(file)})
    model = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4,
                         download_root=str(retained / "asr-model"), local_files_only=True)
    tok = Tokenizer(model.hf_tokenizer, model.model.is_multilingual, task="transcribe", language="vi")
    def inspect(file, text):
        with wave.open(str(file), "rb") as w:
            rate = w.getframerate()
            audio = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
        divisor = math.gcd(rate, 16000)
        pcm = resample_poly(audio, 16000 // divisor, rate // divisor)
        features = model.feature_extractor(pcm)
        aligned = model.find_alignment(tok, [tok.encode(text)], model.encode(pad_or_trim(features)), min(features.shape[-1], 3000))[0]
        segments, _ = model.transcribe(pcm, language="vi", beam_size=5, word_timestamps=True, condition_on_previous_text=False)
        recognized = [{"text": s.text, "start": s.start, "end": s.end} for s in segments]
        return {"knownText": text, "forcedAcousticAlignment": [{k: float(v) if k in ["start", "end", "probability"] else v for k, v in a.items() if k != "tokens"} for a in aligned], "asr": recognized}
    receipt["analysisRuntime"] = {m: version(m) for m in ["faster-whisper", "ctranslate2"]}
    receipt["joinedAnalysis"] = inspect(receipt["file"], " ".join(u["text"] for u in receipt["utterances"]))
    for u in receipt["utterances"]:
        u["analysis"] = inspect(u["file"], u["text"])
    # A repeatable waveform-envelope measurement, NOT phonetic ground truth.
    # Report sensitivity to two RMS thresholds; don't promote it to word time.
    with wave.open(receipt["file"], "rb") as w:
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(float) / 32768
    joined_words = receipt["joinedAnalysis"]["forcedAcousticAlignment"]
    next_word = 0
    for u in receipt["utterances"]:
        chunk = pcm[u["startSample"]:u["endSample"]]
        hop = round(receipt["sampleRate"] * .005)
        rms = [float(np.sqrt(np.mean(chunk[i:i+hop]**2))) for i in range(0, len(chunk), hop)]
        u["activityOnsetsSeconds"] = {str(threshold): next((i*.005 for i in range(len(rms)-2) if all(v > threshold for v in rms[i:i+3])), None) for threshold in [.002, .005]}
        absolute = u["startSample"] / receipt["sampleRate"]
        forced_start = joined_words[next_word]["start"]
        u["forcedStartMinusContainerMs"] = round((forced_start-absolute)*1000, 3)
        u["frameRoundingErrorMs"] = round((math.floor(absolute*30+.5)/30-absolute)*1000, 3)
        next_word += len(u["analysis"]["forcedAcousticAlignment"])
    if normal:
        (OUT / "normal-analysis.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
        print("Saved", OUT / "normal-analysis.json", flush=True)
        return
    # Held pilot WAVs remain read-only; these are candidate acoustic alignments,
    # with no independent reference boundary available in continuous audio.
    held = json.loads((ROOT / "storage/l4-voiced-pilot/audio-evidence.json").read_text(encoding="utf-8"))
    u = held["voices"][0]
    file = ROOT / "storage" / u["media"].removeprefix("/media/")
    receipt["retainedPilot"] = {"sha256": hashlib.sha256(file.read_bytes()).hexdigest(), "file": str(file),
                                "analysis": inspect(file, u["script"])}
    (OUT / "measurement.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Saved", OUT / "measurement.json", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["synth", "analyze", "analyze-normal"])
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    if args.mode == "synth":
        synth()
    else:
        analyze(normal=args.mode == "analyze-normal")
