"""One row of four successive sampled frames per design reference."""
import sys
from PIL import Image, ImageDraw, ImageOps
out, *paths = sys.argv[1:]
w,h=120,194
cols=4
if not paths or len(paths) % cols:
    raise ValueError("Expected four ordered samples per reference")
sheet=Image.new("RGB",(cols*w,(len(paths)//cols)*(h+18)), "#eeeeea")
draw=ImageDraw.Draw(sheet)
for i,src in enumerate(paths):
    with Image.open(src) as frame:
        thumb=ImageOps.contain(frame.convert("RGB"),(w-6,h-4))
    x=(i%cols)*w;y=(i//cols)*(h+18)
    sheet.paste(thumb,(x+(w-thumb.width)//2,y))
    if i % cols == 0:
        draw.text((x+8,y+h),f"Reference {i//cols+1}",fill="#141414")
sheet.save(out,format="JPEG",quality=90)
