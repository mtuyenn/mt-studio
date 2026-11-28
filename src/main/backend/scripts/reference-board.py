"""Make a small design contact sheet from actual previously sampled reference frames."""
import sys
from PIL import Image, ImageDraw, ImageOps
out, *paths = sys.argv[1:]
w,h=200,300
cols=min(4,len(paths))
sheet=Image.new("RGB",(cols*w,((len(paths)+cols-1)//cols)*(h+24)), "#eeeeea")
draw=ImageDraw.Draw(sheet)
for i,src in enumerate(paths):
    with Image.open(src) as frame:
        thumb=ImageOps.contain(frame.convert("RGB"),(w-6,h-4))
    x=(i%cols)*w;y=(i//cols)*(h+24)
    sheet.paste(thumb,(x+(w-thumb.width)//2,y))
    draw.text((x+8,y+h),str(i+1),fill="#141414")
sheet.save(out,format="JPEG",quality=90)
