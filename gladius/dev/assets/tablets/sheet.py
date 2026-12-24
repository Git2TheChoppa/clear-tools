"""Everything in the armoury that cannot be put on a stand, in one picture (6 across, 176 px each, in the order of PICS in index.html):
titles (from relief.py), then trails and knockout effects (photographs, 600 px square).   python sheet.py <tablets dir> <photos dir> <out.webp> [names]
What is won at the feast has a sheet of its own (picsf, in the order of PICSF), so that the first sheet stays as it is:
  python sheet.py <tablets dir> <photos dir> picsf.webp ti_saturn,t_snow,t_candles,x_parcels,x_snowman"""
import sys, numpy as np
from PIL import Image, ImageEnhance
from scipy import ndimage
T, P, OUT = sys.argv[1:4]; N = 176; ONLY = sys.argv[4].split(',') if len(sys.argv) > 4 else None
IDS = 'ti_recruit ti_tiro ti_calc ti_veteran ti_crowd ti_lion ti_wall ti_wreck ti_rudis ti_chosen ti_m_gladius ti_m_spear ti_m_twin ti_m_maul t_dust t_embers t_petals t_gold t_shadow t_lightning t_iris x_sand x_rose x_neptune x_aureus x_jupiter x_vesuvius x_phoenix x_styx'.split()
if ONLY: IDS = ONLY
y, x = np.mgrid[0:N, 0:N]; r = np.hypot(x - N / 2 + .5, y - N / 2 + .5) / (N / 2); mask = np.clip((.985 - r) / .33, 0, 1); mask = mask * mask * (3 - 2 * mask)
o = Image.new('RGBA', (min(6, len(IDS)) * N, -(-len(IDS) // 6) * N))
for k, i in enumerate(IDS):
    if i.startswith('ti_'): m = Image.open(f'{T}/{i}.png').convert('RGBA')
    else:
        s = Image.open(f'{P}/{i}.png').convert('RGB')
        if i[0] == 't':  # the same moment without a trail (t_none.png) is taken away in part, so the trail stands before a dark arena
            b = np.asarray(Image.open(f'{P}/t_none.png').convert('RGB'), float); a = np.asarray(s, float); d = ndimage.gaussian_filter(np.abs(a - b).max(axis=2), 2.5)[..., None]; a = a - b * .62 * (1 - np.clip((d - 8) / 46, 0, 1) * {'t_lightning': .12, 't_shadow': .15, 't_iris': .5, 't_snow': .6}.get(i, 1)); s = Image.fromarray(np.clip(a * 1.14, 0, 255).astype(np.uint8)).crop((30, 30, 570, 570)); s = ImageEnhance.Color(s).enhance(1.2)
        else: s = s.crop((62, 50, 538, 526)); s = ImageEnhance.Color(s).enhance(1.08)
        a = np.asarray(s.resize((N, N), Image.LANCZOS), float); shade = (1 - .5 * np.clip((r - .45) / .5, 0, 1))[..., None]; m = Image.fromarray(np.dstack([a * shade, mask * 255]).clip(0, 255).astype(np.uint8), 'RGBA')
    o.paste(m, ((k % 6) * N, (k // 6) * N))
o.save(OUT, quality=80, method=6, alpha_quality=85); o.save(OUT.replace('.webp', '.png')); import os; print(o.size, os.path.getsize(OUT) // 1024, 'kB')
