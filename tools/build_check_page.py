"""Make docs/board-check.html, a tap-through page for checking data/regions.json against the real board.
Usage: python3 tools/build_check_page.py board.png
board.png = board photos flattened and joined, 6500 px wide (5 px per map unit).
The page embeds the publisher's artwork, so keep it out of any public repo."""
import base64, io, json, pathlib, sys
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
im = Image.open(sys.argv[1]).convert('RGB'); k = im.width/1300; TW, TH = 1300, 1127
tiles = []
for y in range(0, im.height, TH):
    for x in range(0, im.width, TW):
        t = im.crop((x, y, min(x+TW, im.width), min(y+TH, im.height))); b = io.BytesIO(); t.save(b, 'JPEG', quality=80, optimize=True)
        # 1 px of overlap hides hairlines between tiles
        tiles.append(f'<image href="data:image/jpeg;base64,{base64.b64encode(b.getvalue()).decode()}" x="{x}" y="{y}" width="{t.width+1}" height="{t.height+1}" preserveAspectRatio="none"/>')
d = json.load(open(ROOT/'data/regions.json'))
for r in d['regions']:
    # a region without a settlement has its name at x, y: put the dot just above the name
    r['x'], r['y'] = round((r['x']-260)*k), round((r['y']-267-(0 if r['settlement'] else 12))*k)
out = (ROOT/'tools/board-check.template.html').read_text().replace('/*DATA*/', json.dumps(d, ensure_ascii=False)).replace('<!--TILES-->', ''.join(tiles))
(ROOT/'docs/board-check.html').write_text(out); print(len(tiles), 'tiles', len(out)//1024, 'KB')
