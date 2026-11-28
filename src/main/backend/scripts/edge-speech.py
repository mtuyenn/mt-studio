import asyncio
import json
import sys
from pathlib import Path
import edge_tts


async def synthesize(text, voice, output):
    words = []
    stream = edge_tts.Communicate(text, voice, boundary="WordBoundary")
    with open(output, "wb") as audio:
        async for event in stream.stream():
            if event["type"] == "audio":
                audio.write(event["data"])
            elif event["type"] == "WordBoundary":
                words.append({"word": event["text"], "at": round(event["offset"] * 30 / 10000000)})
    print(json.dumps(words, ensure_ascii=True))


if __name__ == "__main__":
    asyncio.run(synthesize(*sys.argv[1:]))
