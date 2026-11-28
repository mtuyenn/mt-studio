"""Preset-only VieNeu inference. Audio is written with Python's wave module."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import unicodedata
import wave

ROOT = Path(__file__).resolve().parents[4]
os.environ.setdefault("HF_HOME", str(ROOT / "storage" / "models" / "huggingface"))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("DO_NOT_TRACK", "1")


def voice_id(name):
    plain = unicodedata.normalize("NFKD", name.replace("Đ", "D").replace("đ", "d"))
    return "vieneu-" + "-".join(plain.encode("ascii", "ignore").decode().lower().split())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--prepare", action="store_true")
    parser.add_argument("--text-file", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--voice")
    parser.add_argument("--samples", type=Path)
    args = parser.parse_args()
    from vieneu import Vieneu
    import numpy as np

    tts = Vieneu(backend="onnx", device="cpu", threads=4)
    presets = {voice_id(name): name for _, name in tts.list_preset_voices()}

    def synthesize(text, key, output):
        if key not in presets:
            raise ValueError("Unknown VieNeu voice " + key)
        # Each utterance has its OWN waveform. These are exact container
        # boundaries, not inferred words or a claim about acoustic onset.
        texts = [s.strip() for s in re.split(r"(?<=[.!?…])\s+|\n+", text) if s.strip()]
        parts, anchors = [], []
        offset = 0
        for i, utterance in enumerate(texts):
            audio = np.asarray(tts.infer(utterance, voice=presets[key], denoise=False), dtype=np.float32)
            if audio.ndim != 1 or audio.size == 0 or not np.isfinite(audio).all():
                raise ValueError("Invalid local speech output")
            part = (np.clip(audio, -1, 1) * 32767).astype("<i2")
            if i:
                pause = np.zeros(round(.15 * tts.sample_rate), dtype="<i2")
                parts.append(pause)
                offset += len(pause)
            anchors.append({"text": utterance, "startSample": offset, "endSample": offset + len(part),
                            "pcmHash": hashlib.sha256(part.tobytes()).hexdigest()})
            parts.append(part)
            offset += len(part)
        if not parts:
            raise ValueError("Empty local speech input")
        pcm = np.concatenate(parts)
        with wave.open(str(output), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(tts.sample_rate)
            wav.writeframes(pcm.tobytes())
        evidence = {"version": "vieneu-utterances-v1", "spoken": text, "sampleRate": tts.sample_rate,
                    "samples": len(pcm), "pcmHash": hashlib.sha256(pcm.tobytes()).hexdigest(), "utterances": anchors}
        Path(str(output) + ".anchors.json").write_text(json.dumps(evidence, ensure_ascii=False), encoding="utf-8")
        print(json.dumps({"voice": key, "seconds": len(pcm) / tts.sample_rate}), flush=True)

    if args.samples:
        args.samples.mkdir(parents=True, exist_ok=True)
        for key in presets:
            synthesize("Xin chào, đây là giọng đọc tiếng Việt của tôi.", key, args.samples / (key + ".wav"))
    elif not args.prepare:
        synthesize(args.text_file.read_text(encoding="utf-8"), args.voice, args.output)
    print(json.dumps({"voices": len(presets), "prepared": True}), flush=True)


if __name__ == "__main__":
    main()
