"""Arrange decoded video frames into ordered strips for motion review."""
import json,sys
from PIL import Image,ImageOps,ImageDraw
packet=json.load(open(sys.argv[1],encoding="utf-8"))
for scene in packet:
    if "stills" in scene:
        frames = scene["stills"]
        with Image.open(frames[0]["file"]) as first:
            width, height = first.size
        sheet = Image.new("RGB", (2 * width, ((len(frames) + 1) // 2) * (height + 24)), "#131820")
        draw = ImageDraw.Draw(sheet)
        for cell, frame in enumerate(frames):
            x, y = cell % 2 * width, cell // 2 * (height + 24)
            with Image.open(frame["file"]) as original:
                if original.size != (width, height):
                    raise ValueError("Inconsistent decoded frame dimensions")
                sheet.paste(original.convert("RGB"), (x, y))
            draw.text((x + 5, y + height + 4), f'frame {frame["frame"]}', fill="white")
        sheet.save(scene["file"])
        continue
    rows=scene["windows"];w,h=216,384;cols=5
    sheet=Image.new("RGB",(cols*w,len(rows)*(h+30)),"#131820")
    draw=ImageDraw.Draw(sheet)
    for row,frames in enumerate(rows):
        for col,frame in enumerate(frames):
            with Image.open(frame["file"]) as original:
                image=ImageOps.contain(original.convert("RGB"),(w,h))
            x=col*w;y=row*(h+30)
            sheet.paste(image,(x+(w-image.width)//2,y))
            draw.text((x+5,y+h+5),f'frame {frame["frame"]}',fill="white")
    sheet.save(scene["file"])
