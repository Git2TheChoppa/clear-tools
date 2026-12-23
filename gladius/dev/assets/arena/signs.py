# Painted panels for the podium wall: signwriting and fresco figures on dark lime plaster, worn at the edges.
#   python signs.py figures <dir>            render the fresco figures (Cycles, side view, one .npy per scene)
#   python signs.py sheet <dir> <out.webp>   compose the sheet: 1024 x 1024, two columns of four 512 x 256 panels (5.3 m x 2.4 m each)
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
PW, PH, SS = 512, 256, 3
WINE, SLATE, IVORY, OCHRE, RED = (74, 24, 22), (26, 40, 46), (222, 208, 172), (198, 146, 70), (150, 52, 36)
SERIF, SERIFB = '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf', '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'

def figures(d):
    import bpy, figure as G, people as Q
    os.makedirs(d, exist_ok=True)
    def box(c, R, s): v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * s / 2; f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; return dict(v=v @ np.asarray(R).T + c, f=f, kind='mantle')
    def along(a): a = np.asarray(a, float); a /= np.linalg.norm(a); b = np.cross([0, 1, 0], a); b = b / np.linalg.norm(b) if np.linalg.norm(b) > 1e-3 else np.array([1., 0, 0]); return np.stack([b, np.cross(a, b), a], 1)  # local z runs along a
    def man(kit, pose, face, x0):
        F = G.Figure(G.macro('male', 'young', 'caucasian', 'maxmuscle', 'averageweight'), 'body_male_generic', 1.03); aims, turns = pose; full = dict(aims)
        for n in aims: full[n.replace('01.', '02.')] = aims[n]
        F.pose(full, turns); F.lift = -min(F.at(n, True)[1] for n in ('foot.L', 'foot.R')) + .03; bv, bf, bu, buv = F.mesh('body_male_generic'); out = [dict(v=bv, f=bf, uv=buv, uvl=bu, kind='skin', tex='skin_young_caucasian_male.jpg', beard=False, fig=F)]
        w = G.pw('body_male_generic'); leg = [F.ix[n] for n in F.ix if n.startswith(('upperleg01', 'upperleg02', 'pelvis', 'root', 'spine05'))]; k = w[:, leg].sum(1); wy = F.at('spine04')[1]; hipf = [q for q in bf if (k[q] > .55).all() and bv[q][:, 1].mean() > .62]
        n = (bv - np.array([bv[:, 0].mean(), 0, bv[:, 2].mean()])); n[:, 1] = 0; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-6; out.append(dict(v=bv + n * .035, f=hipf, kind='tunic', stripe=False, hem=False, solid=True))
        hd, tp = F.at('head'), F.at('head', True); up = (tp - hd) / np.linalg.norm(tp - hd); hR = F.R[F.ix['head']]; c = hd + up * .085 + hR @ np.array([0, 0, .015]); th = np.linspace(0, math.pi, 14); ph = np.linspace(0, 2 * math.pi, 24, endpoint=False); v = np.array([c + hR @ np.array([.122 * math.sin(t) * math.sin(p), .16 * math.cos(t), .14 * math.sin(t) * math.cos(p)]) for t in th for p in ph]); keep = np.ones((14, 24), bool); out.append(dict(v=v, f=Q.grid_faces(14, 24, keep), kind='mantle', solid=True)); out.append(box(c + hR @ np.array([0, .02, 0]), hR, np.array([.3, .025, .34])))
        cr = [c + hR @ np.array([s * .012, .16 * math.cos(a) * r, .15 * math.sin(a) * r]) for r in (1, 1.55) for a in np.linspace(-1.9, 1.0, 16) for s in (-1, 1)]; cr = np.array(cr); f = [];
        for i in range(15): a, b = i * 2, (i + 1) * 2; f += [(a, b, b + 32, a + 32), (a + 1, a + 33, b + 33, b + 1), (a + 32, b + 32, b + 33, a + 33)]
        out.append(dict(v=cr, f=f, kind='tunic', stripe=False, hem=False)); hR_, hL_ = F.at('finger3-1.R'), F.at('finger3-1.L'); aR = F.at('wrist.R') - F.at('lowerarm01.R')
        if kit == 'sword': d_ = np.array([0, .35, 1.]); d_ /= np.linalg.norm(d_); out.append(box(hR_ + d_ * .34, along(d_), np.array([.02, .055, .6]))); out.append(box(hR_ + d_ * .03, along(d_), np.array([.05, .17, .035])))
        if kit == 'trident':
            d_ = np.array([0, -.12, 1.]); d_ /= np.linalg.norm(d_); R = along(d_); out.append(box(hR_ + d_ * .35, R, np.array([.03, .03, 2.0]))); out.append(box(hR_ + d_ * 1.35, R, np.array([.03, .3, .03])))
            for q in (-.14, 0, .14): out.append(box(hR_ + d_ * 1.5 + R[:, 1] * q, R, np.array([.02, .025, .3])))
        if kit == 'sword': a = np.linspace(-.9, .9, 9); y = np.linspace(-.48, .48, 2); c = hL_ + np.array([0, .02, .05]); v = np.array([c + np.array([.34 * math.sin(t), yy, .2 * math.cos(t) - .1]) for yy in y for t in a]); out.append(dict(v=v, f=[(i, i + 1, i + 10, i + 9) for i in range(8)], kind='tunic', stripe=False, hem=False)); out.append(box(c + np.array([0, 0, .12]), np.eye(3), np.array([.12, .12, .06])))
        cs = math.cos(face * math.pi / 2); sn = math.sin(face * math.pi / 2); R = np.array([[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]])
        for p in out: p['v'] = p['v'] @ R.T + np.array([x0, 0, 0])
        return out
    def A(**k): return {n.replace('_', '.'): v for n, v in k.items()}
    lunge = (A(upperleg01_L=(.12, -.62, .85), lowerleg01_L=(.05, -1, -.12), upperleg01_R=(-.12, -.9, -.45), lowerleg01_R=(-.05, -.8, -.6), upperarm01_L=(.3, -.5, .8), lowerarm01_L=(-.1, .12, 1), upperarm01_R=(-.7, .1, -.5), lowerarm01_R=(-.1, .5, .9)), {'spine05': G.axis_angle((1, 0, 0), .24), 'neck02': G.axis_angle((1, 0, 0), -.12)})
    guard = (A(upperleg01_L=(.14, -.75, .6), lowerleg01_L=(.05, -1, -.35), upperleg01_R=(-.14, -.95, -.15), lowerleg01_R=(-.05, -.75, -.7), upperarm01_L=(.3, -.35, .9), lowerarm01_L=(-.1, .25, 1), upperarm01_R=(-.6, -.75, -.4), lowerarm01_R=(-.1, -.1, 1)), {'spine05': G.axis_angle((1, 0, 0), .1)})
    thrust = (A(upperleg01_L=(.12, -.6, .85), lowerleg01_L=(.05, -1, -.1), upperleg01_R=(-.12, -.85, -.55), lowerleg01_R=(-.05, -.75, -.65), upperarm01_L=(.3, -.1, .9), lowerarm01_L=(-.05, -.05, 1), upperarm01_R=(-.35, -.55, .4), lowerarm01_R=(-.05, -.12, 1)), {'spine05': G.axis_angle((1, 0, 0), .3), 'neck02': G.axis_angle((1, 0, 0), -.2)})
    raised = (A(upperleg01_L=(.16, -1, .1), lowerleg01_L=(.05, -1, -.06), upperleg01_R=(-.16, -1, -.1), lowerleg01_R=(-.05, -1, -.12), upperarm01_L=(.4, -.8, .5), lowerarm01_L=(-.1, -.1, 1), upperarm01_R=(-.35, 1, .1), lowerarm01_R=(0, 1, .25)), {})
    scenes = {'duel': [('sword', lunge, .68, -1.0), ('sword', guard, -.7, 1.0)], 'net': [('trident', thrust, .72, -1.3), ('sword', guard, -.7, 1.15)], 'win': [('sword', raised, .45, 0)]}
    for name, sc in scenes.items():
        s = Q.setup(24); s.render.resolution_x, s.render.resolution_y = 1200, 760; bpy.data.cameras['c'].ortho_scale = 4.0; o = bpy.data.objects['c']; o.location = (0, -10, 1.15); o.rotation_euler = (math.pi / 2, 0, 0); s.cycles.use_denoising = True
        parts = [p for k, ps, fc, x in sc for p in man(k, ps, fc, x)]; obs = [Q.add(p) for p in parts]; res = []
        for mask in (False, True):
            for ob, p in zip(obs, parts): ob.data.materials.clear(); ob.data.materials.append(Q.material(p, mask))
            f = os.path.join(d, 'f.exr'); s.render.filepath = f; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f); res.append(np.array(im.pixels[:], np.float32).reshape(760, 1200, 4)[::-1]); bpy.data.images.remove(im); os.remove(f)
        np.save(os.path.join(d, name + '.npy'), np.concatenate([res[0], res[1]], 2)); print(name, flush=True)

def sheet(d, out):
    from PIL import Image, ImageDraw, ImageFont
    from scipy.ndimage import gaussian_filter, sobel, zoom
    rg = np.random.default_rng(9); W, H = PW * SS, PH * SS
    def noise(sig, seed): n = gaussian_filter(np.random.default_rng(seed).standard_normal((H, W)), sig, mode='wrap'); return (n - n.mean()) / n.std()
    def text(dr, t, cy, h, col, bold=True, sx=.86, track=.1, maxw=.84):  # tall, slightly condensed capitals, letter by letter so the spacing can breathe
        f = ImageFont.truetype(SERIFB if bold else SERIF, int(h / .66)); w = [f.getlength(c) for c in t]; tr = h * track; tot = sum(w) + tr * (len(t) - 1); k = min(sx, W * maxw / tot); L = Image.new('L', (int(tot) + 40, int(h * 2.2)), 0); q = ImageDraw.Draw(L); x = 20
        for c, cw in zip(t, w): q.text((x, h * .5), c, font=f, fill=255); x += cw + tr
        bb = L.getbbox(); L = L.crop((0, bb[1], L.width, bb[3])); L = L.resize((int(L.width * k), L.height), Image.LANCZOS); dr._img.paste(Image.new('RGB', L.size, col), (int(W / 2 - L.width / 2), int(cy - L.height / 2)), L); return L.width
    def leaf(q, x, y, a, l, w, col): p = []; n = 9
    def branch(q, x0, y0, x1, y1, col, n=9, l=30, bend=.0):  # a laurel or palm twig
        for i in range(n):
            t = (i + .6) / n; x = x0 + (x1 - x0) * t; y = y0 + (y1 - y0) * t + bend * math.sin(t * math.pi); a = math.atan2(y1 - y0 + bend * math.pi * math.cos(t * math.pi), x1 - x0)
            for s in (-1, 1): b = a + s * .62; ll = l * (1 - .35 * t); cx, cy = x + math.cos(b) * ll * .55, y + math.sin(b) * ll * .55; pts = [(cx + math.cos(b) * ll * .5 * math.cos(u) - math.sin(b) * ll * .17 * math.sin(u), cy + math.sin(b) * ll * .5 * math.cos(u) + math.cos(b) * ll * .17 * math.sin(u)) for u in np.linspace(0, 2 * math.pi, 14)]; q.polygon(pts, fill=col)
        q.line([(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + bend * math.sin(t * math.pi)) for t in np.linspace(0, 1, 12)], fill=col, width=4)
    def wreath(q, cx, cy, R, col, n=13, l=34):
        for s in (-1, 1):
            for i in range(n): a = math.pi / 2 + s * (.25 + i / n * 2.45); x, y = cx + math.cos(a) * R, cy + math.sin(a) * R; b = a + s * (math.pi / 2 + .35); [q.polygon([(x + math.cos(b + e) * l * .5 * (1 + math.cos(u)) - math.sin(b + e) * l * .17 * math.sin(u), y + math.sin(b + e) * l * .5 * (1 + math.cos(u)) + math.cos(b + e) * l * .17 * math.sin(u)) for u in np.linspace(0, 2 * math.pi, 14)], fill=col) for e in (-.5, .4)]
    def amphora(q, cx, cy, h, col):
        pr = [(.05, -.5), (.12, -.47), (.075, -.42), (.075, -.24), (.2, -.12), (.25, .02), (.19, .24), (.07, .43), (.04, .5)]; q.polygon([(cx + a * h, cy + b * h) for a, b in pr] + [(cx - a * h, cy + b * h) for a, b in pr[::-1]], fill=col)
        for s in (-1, 1): q.arc([cx + s * .14 * h - .1 * h, cy - .43 * h, cx + s * .14 * h + .1 * h, cy - .1 * h], 0, 360, fill=col, width=max(3, int(h * .035)))
    def helmet(q, cx, cy, h, col, bg): q.pieslice([cx - .3 * h, cy - .38 * h, cx + .3 * h, cy + .22 * h], 180, 360, fill=col); q.rectangle([cx - .3 * h, cy - .09 * h, cx + .3 * h, cy + .28 * h], fill=col); q.ellipse([cx - .5 * h, cy - .06 * h, cx + .5 * h, cy + .1 * h], fill=col); [q.ellipse([cx + s * .14 * h - .07 * h, cy + .1 * h, cx + s * .14 * h + .07 * h, cy + .2 * h], fill=bg) for s in (-1, 1)]; q.pieslice([cx - .16 * h, cy - .62 * h, cx + .16 * h, cy - .1 * h], 180, 360, fill=col)
    def swords(q, cx, cy, h, col):
        for s in (-1, 1): a = math.pi / 2 + s * .95; dx, dy = math.cos(a), -math.sin(a); nx, ny = -dy, dx; P = lambda t, w: (cx + dx * t * h + nx * w * h, cy + dy * t * h + ny * w * h); q.polygon([P(-.28, .035), P(.5, .035), P(.62, 0), P(.5, -.035), P(-.28, -.035)], fill=col); q.polygon([P(-.28, .12), P(-.23, .12), P(-.23, -.12), P(-.28, -.12)], fill=col); q.polygon([P(-.48, .03), P(-.28, .03), P(-.28, -.03), P(-.48, -.03)], fill=col)
    def fresco(im, name, cx, h, cols):  # a posterised painting of a rendered scene: three tones and a dark contour
        a = np.load(os.path.join(d, name + '.npy')); al = a[..., 3]; g = a[..., :3].mean(2) / np.maximum(al, 1e-3); R, B = a[..., 4], a[..., 6]; k = np.where((R > .5) & (B > .5), 1, np.where(R > .5, 2, 0)); ys, xs = np.where(al > .5); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; g = gaussian_filter(g, 1.2)
        t = np.where(g > .4, 1.12, np.where(g > .2, .84, .5)); C = np.array(cols, float)[k] * t[..., None]; ed = np.hypot(sobel(gaussian_filter(k.astype(float), 1), 0), sobel(gaussian_filter(k.astype(float), 1), 1)); eg = np.hypot(sobel(g, 0), sobel(g, 1)); C = C * (1 - np.clip(np.maximum(ed * .5, (eg - .55) * 1.2), 0, .75))[..., None]
        I = Image.fromarray(np.clip(np.concatenate([C, al[..., None] * 255], 2)[y0:y1, x0:x1], 0, 255).astype(np.uint8), 'RGBA'); s = h / I.height; I = I.resize((int(I.width * s), int(h)), Image.LANCZOS); im.paste(I, (int(cx - I.width / 2), int(H * .85 - h)), I)
    def panel(field, draw):
        im = Image.new('RGB', (W, H), field); q = ImageDraw.Draw(im); q._img = im; m = 26; q.rectangle([m, m, W - m, H - m], outline=OCHRE, width=6); q.rectangle([m + 16, m + 16, W - m - 16, H - m - 16], outline=tuple(int(c * .7) for c in OCHRE), width=2); draw(im, q); return im
    def p0(im, q): text(q, 'SENATVS', H * .3, 128, IVORY, maxw=.42, track=.16); text(q, 'POPVLVSQVE', H * .52, 128, IVORY, maxw=.5, track=.1); text(q, 'ROMANVS', H * .74, 128, IVORY, maxw=.42, track=.16); [wreath(q, W * .5 + s * 566, H * .5, 104, OCHRE, 12, 44) for s in (-1, 1)]
    def p1(im, q): text(q, 'VINVM·FALERNVM', H * .44, 168, IVORY, maxw=.6); text(q, 'CAVPONA·ASELLINAE', H * .74, 62, OCHRE, maxw=.5, track=.22); [amphora(q, W * .5 + s * 600, H * .5, 400, OCHRE) for s in (-1, 1)]
    def p2(im, q): fresco(im, 'duel', W * .5, H * .76, [(196, 128, 84), IVORY, RED]); [branch(q, W * .5 + s * 640, H * .82, W * .5 + s * 610, H * .18, OCHRE, 9, 58) for s in (-1, 1)]
    def p3(im, q): text(q, 'PANEM', H * .31, 150, IVORY, maxw=.5, track=.2); text(q, 'ET·CIRCENSES', H * .68, 150, IVORY, maxw=.72); [q.ellipse([W * .5 + s * 480 - 54, H * .31 - 54, W * .5 + s * 480 + 54, H * .31 + 54], outline=OCHRE, width=9) for s in (-1, 1)]; [q.line([W * .5 + s * 480 + math.cos(a) * 54, H * .31 + math.sin(a) * 54, W * .5 + s * 480 - math.cos(a) * 54, H * .31 - math.sin(a) * 54], fill=OCHRE, width=6) for s in (-1, 1) for a in (0, .785, 1.571, 2.356)]
    def p4(im, q): text(q, 'LVDVS·MAGNVS', H * .47, 176, IVORY, maxw=.56); text(q, 'CAPVA·ROMA', H * .77, 56, OCHRE, maxw=.4, track=.3); [helmet(q, W * .5 + s * 576, H * .54, 270, OCHRE, WINE) for s in (-1, 1)]
    def p5(im, q): fresco(im, 'net', W * .5, H * .76, [(196, 128, 84), IVORY, (58, 92, 96)]); [q.ellipse([W * .5 + s * 630 - 60, H * .5 - 60, W * .5 + s * 630 + 60, H * .5 + 60], outline=OCHRE, width=12) for s in (-1, 1)]; [q.ellipse([W * .5 + s * 630 - 20, H * .5 - 20, W * .5 + s * 630 + 20, H * .5 + 20], fill=OCHRE) for s in (-1, 1)]
    def p6(im, q): text(q, 'GARVM·OPTIMVM', H * .42, 160, IVORY, maxw=.7); text(q, 'EX·OFFICINA·SCAVRI', H * .7, 64, OCHRE, maxw=.52, track=.2); [q.polygon([(W * .5 + s * (470 + x), H * .7 + y) for x, y in [(0, 0), (40, -26), (110, -30), (170, -6), (206, -34), (196, 0), (206, 34), (170, 6), (110, 30), (40, 26)]], fill=OCHRE) for s in (-1, 1)]
    def p7(im, q): fresco(im, 'win', W * .5, H * .78, [(196, 128, 84), IVORY, RED]); [branch(q, W * .5 + s * 250, H * .82, W * .5 + s * 330, H * .2, OCHRE, 10, 56) for s in (-1, 1)]; [q._img.paste(Image.new('RGB', L.size, IVORY), (int(W * .5 + s * 520 - L.width / 2), int(H * .5 - L.height / 2)), L) for s, L in ((-1, word('MISSVS')), (1, word('VICTOR')))]
    def word(t):
        f = ImageFont.truetype(SERIFB, 128); L = Image.new('L', (900, 200), 0); q = ImageDraw.Draw(L); x = 20
        for c in t: q.text((x, 20), c, font=f, fill=255); x += f.getlength(c) + 12
        L = L.crop(L.getbbox()); return L.resize((int(L.width * min(.82, 330 / L.width)), L.height), Image.LANCZOS)
    P = [(WINE, p0), (SLATE, p1), (WINE, p2), (SLATE, p3), (WINE, p4), (SLATE, p5), (WINE, p6), (SLATE, p7)]; S = Image.new('RGB', (PW * 2, PH * 4))
    for i, (f, dr) in enumerate(P):
        if i == 4: SL = WINE
        a = np.asarray(panel(f, dr), np.float32); fade = noise(110, 40 + i) * 5 + noise(24, 60 + i) * 3; wear = np.clip(noise(5, 80 + i) * .6 + noise(16, 100 + i) * .8 + noise(60, 110 + i) * .5 - 2.05, 0, 1) * 1.6; y = np.linspace(0, 1, H)[:, None]; low = np.clip((y - .82) / .18, 0, 1) ** 2
        a = a * (1 + noise(2, 120 + i)[..., None] * .025) + fade[..., None]; pl = np.array([150, 138, 116], np.float32) + noise(3, 140 + i)[..., None] * 9; w = np.clip(wear + low * .35 * (noise(9, 150 + i) > .1), 0, 1)[..., None]; a = a * (1 - w * .85) + pl * w * .85; a = a * (1 - .16 * low[..., None])
        S.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((PW, PH), Image.LANCZOS), ((i % 2) * PW, (i // 2) * PH))
    S.save(out, quality=80, method=6); print(os.path.getsize(out))
if __name__ == '__main__': figures(sys.argv[2]) if sys.argv[1] == 'figures' else sheet(sys.argv[2], sys.argv[3])
