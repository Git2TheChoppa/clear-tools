# sheet.py <out.png> <cols> <cellW> img1 img2 ...   — contact sheet with file-name labels
import sys
from PIL import Image, ImageDraw
out, cols, cw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); files = sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
rows, y = [], 0
for i in range(0, len(ims), cols):
    r = ims[i:i + cols]; rows.append((r, max(int(im.height * cw / im.width) for im in r)))
sheet = Image.new('RGB', (cols * cw, sum(h for _, h in rows)), (20, 20, 20)); d = ImageDraw.Draw(sheet); k = 0
for r, h in rows:
    for j, im in enumerate(r):
        sheet.paste(im.resize((cw, int(im.height * cw / im.width)), Image.LANCZOS), (j * cw, y))
        name = files[k].split('/')[-1].rsplit('.', 1)[0]; d.rectangle([j * cw, y, j * cw + 7 * len(name) + 8, y + 15], fill=(0, 0, 0)); d.text((j * cw + 4, y + 2), name, fill=(255, 255, 255)); k += 1
    y += h
sheet.save(out)
