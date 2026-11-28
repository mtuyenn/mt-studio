"""Arrange decoded video frames into ordered strips for motion review."""
import json,sys
from PIL import Image,ImageOps,ImageDraw
packet=json.load(open(sys.argv[1],encoding="utf-8"))
for scene in packet:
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
    sheet.save(scene["file"],quality=92)
