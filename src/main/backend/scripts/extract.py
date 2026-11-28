import json, sys
from pypdf import PdfReader
sys.stdout.reconfigure(encoding='utf-8')
pages = PdfReader(sys.argv[2]).pages
result = [f"Trang {i+1}\n{text}" for i,page in enumerate(pages) if (text := (page.extract_text() or '').strip())]
print(json.dumps({'text':'\n\n'.join(result)},ensure_ascii=False))
