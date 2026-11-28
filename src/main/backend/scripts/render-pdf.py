"""Rasterize original pages for artwork/review. Never extracts or invents text."""
import json, sys
from pathlib import Path
import pypdfium2 as pdfium

sys.stdout.reconfigure(encoding='utf-8')
source, output, prefix = sys.argv[1:4]
pdf = pdfium.PdfDocument(source)
if not len(pdf) or len(pdf) > 100:
    raise ValueError('PDF cần từ 1 đến 100 trang; hãy chia tài liệu lớn theo phần.')
pages = []
for index in range(len(pdf)):
    page = pdf[index]
    target = Path(output) / f'{prefix}-p{index+1}.png'
    if not target.exists():
        bitmap = page.render(scale=min(2, 1600/max(page.get_size())))
        bitmap.to_pil().save(target)
        bitmap.close()
    pages.append({'number': index+1, 'media': '/media/uploads/'+target.name})
    page.close()
pdf.close()
print(json.dumps({'pages': pages}))
