import json, sys
from PIL import Image

items = json.load(open(sys.argv[1], encoding='utf-8'))
for item in items:
    with Image.open(item['file']) as source:
        image = source.convert('RGB')
        height = round(image.height * 360 / image.width)
        image = image.resize((360, height), Image.Resampling.LANCZOS)
        image.save(item['phoneFile'])
        # Ignore the extreme edges; measure the composition, not letterboxing.
        area = image.crop((18, round(height*.08), 342, round(height*.88))).convert('L')
        histogram = area.histogram()
        total = sum(histogram)
        cumulative = 0
        for p95, count in enumerate(histogram):
            cumulative += count
            if cumulative >= total * .95:
                break
        item['p95'] = p95
        item['brightFraction'] = sum(histogram[72:]) / total
        item['height'] = height
print(json.dumps(items, ensure_ascii=False))
