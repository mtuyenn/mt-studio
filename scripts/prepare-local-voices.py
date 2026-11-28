"""Download the pinned CPU inference artifacts into Hugging Face's local cache."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "storage" / "models" / "huggingface" / "hub"
MODELS = {
    "pnnbao-ump/VieNeu-TTS-v3-Turbo": (
        "61b85e3d937fbbacb387714180e8182823512523",
        {"config.json", "README.md"},
        "onnx_update/",
    ),
    "OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX": (
        "ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae",
        {"moss_audio_tokenizer_decode_full.onnx", "moss_audio_tokenizer_decode_shared.data",
         "moss_audio_tokenizer_decode_step.onnx", "codec_browser_onnx_meta.json",
         "moss_audio_tokenizer_encode.onnx", "moss_audio_tokenizer_encode.data", "README.md"},
        None,
    ),
}


def main():
    jobs = []
    for repo, (revision, names, prefix) in MODELS.items():
        with urllib.request.urlopen("https://huggingface.co/api/models/" + repo + "/revision/" + revision + "?blobs=true") as response:
            metadata = json.load(response)
        cache = CACHE / ("models--" + repo.replace("/", "--"))
        snapshot = cache / "snapshots" / revision
        (cache / "refs").mkdir(parents=True, exist_ok=True)
        for entry in metadata["siblings"]:
            name = entry["rfilename"]
            if name in names or (prefix and name.startswith(prefix)):
                jobs.append((repo, revision, snapshot, entry))
        # The SDK reads these repositories using their default branch.
        # The refs are committed to this revision after all downloads succeed below.

    def download(job):
        repo, revision, snapshot, entry = job
        name = entry["rfilename"]
        output = snapshot / name
        expected = entry.get("lfs", {}).get("sha256")

        def valid():
            if not output.exists() or output.stat().st_size != entry["size"]:
                return False
            if not expected:
                return True
            with output.open("rb") as content:
                return hashlib.file_digest(content, "sha256").hexdigest() == expected

        if valid():
            return
        output.parent.mkdir(parents=True, exist_ok=True)
        temporary = output.with_name(output.name + ".download")
        for attempt in range(3):
            try:
                url = "https://huggingface.co/" + repo + "/resolve/" + revision + "/" + name
                size = entry["size"]
                step = 2 * 1024 * 1024

                def fetch_part(start):
                    end = min(size, start + step) - 1
                    part = temporary.with_name(temporary.name + "." + str(start))
                    if part.exists() and part.stat().st_size == end - start + 1:
                        return part
                    request = urllib.request.Request(url + "?range=" + str(start), headers={"Range": "bytes=" + str(start) + "-" + str(end)})
                    with urllib.request.urlopen(request, timeout=90) as response:
                        data = response.read()
                    if len(data) != end - start + 1:
                        raise ValueError("Incomplete model range " + name)
                    part.write_bytes(data)
                    return part

                with ThreadPoolExecutor(max_workers=16) as parts:
                    files = list(parts.map(fetch_part, range(0, size, step)))
                with temporary.open("wb") as destination:
                    for part in files:
                        destination.write(part.read_bytes())
                os.replace(temporary, output)
                if not valid():
                    raise ValueError("Model integrity mismatch " + name)
                for part in files:
                    part.unlink()
                print(name + " ready", flush=True)
                return
            except Exception:
                if attempt == 2:
                    raise

    with ThreadPoolExecutor(max_workers=2) as workers:
        list(workers.map(download, jobs))
    for repo, (revision, _, _) in MODELS.items():
        (CACHE / ("models--" + repo.replace("/", "--")) / "refs" / "main").write_text(revision)
    print("Pinned local voice models ready.", flush=True)


if __name__ == "__main__":
    main()
