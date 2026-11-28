"""Package the original Google Fonts and notices. Run from the repository root."""
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import quote
from shutil import copytree
ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'src/main/frontend/public/studio-fonts'
DEST.mkdir(parents=True, exist_ok=True)
faces = {
    'Be Vietnam Pro': [('Regular','400'),('Bold','700'),('ExtraBold','800'),('Black','900')],
    'Plus Jakarta Sans': [('[wght]','200 800')],
    'Playfair Display': [('[wght]','400 900')],
    'Montserrat': [('[wght]','100 900')],
}
css = []
for family, variants in faces.items():
    stem = family.replace(' ', '')
    base = 'https://raw.githubusercontent.com/google/fonts/main/ofl/' + stem.lower() + '/'
    def fetch(name, target):
        if not target.exists():
            target.write_bytes(urlopen(base + quote(name), timeout=45).read())
    fetch('OFL.txt', DEST / (stem + '-OFL.txt'))
    for suffix, weight in variants:
        upstream = stem + ('' if '[' in suffix else '-') + suffix + '.ttf'
        filename = stem + '-' + weight.replace(' ', '-') + '.ttf'
        fetch(upstream, DEST / filename)
        css.append(f"@font-face{{font-family:'{family}';src:url('./{filename}') format('truetype');font-style:normal;font-weight:{weight};font-display:swap}}")
(DEST / 'fonts.css').write_text('\n'.join(css), encoding='utf8')
copytree(DEST, ROOT/'storage/templates/pro-fonts', dirs_exist_ok=True)
