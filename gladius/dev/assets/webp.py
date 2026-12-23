# Encodes baked atlases for embedding:  python webp.py <dir> <prefix> [qa] [qn] [qm]   ->  <prefix>_a/_n/_m .webp (albedo, normal, occlusion-roughness-metal)
import sys, os, numpy as np
from PIL import Image
D, P = sys.argv[1], sys.argv[2]; Q = [int(x) for x in sys.argv[3:]] + [84, 88, 84][len(sys.argv) - 3:]
for k, q in zip('anm', Q):
    f = '%s/%s_%s' % (D, P, k); im = Image.open(f + '.png').convert('RGB'); im.save(f + '.webp', quality=q, method=6, use_sharp_yuv=True); a, b = np.asarray(im).astype(int), np.asarray(Image.open(f + '.webp').convert('RGB')).astype(int); e = np.abs(a - b)
    print('%s q%d %6.1f KB  mean error %s  99%% %s' % (os.path.basename(f), q, os.path.getsize(f + '.webp') / 1024, e.mean((0, 1)).round(2).tolist(), np.percentile(e, 99, axis=(0, 1)).tolist()))
