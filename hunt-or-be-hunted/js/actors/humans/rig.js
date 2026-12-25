// What a person is made of: bones, joint positions, material regions. Shared by tools/bake-humans.mjs and the game.
// Rest pose: standing, facing -Z, arms 40 degrees out from the body, 1.80 m tall in boots. Right side = +X.
export const ARM_ANGLE = 40 * Math.PI / 180, UPPER_ARM = 0.29, FOREARM = 0.258, THIGH = 0.43, SHIN = 0.416;
const sa = Math.sin(ARM_ANGLE), ca = Math.cos(ARM_ANGLE);
export const SHOULDER = [0.195, 1.445, 0.005], ELBOW = [SHOULDER[0] + sa * UPPER_ARM, SHOULDER[1] - ca * UPPER_ARM, 0.005];
export const WRIST = [SHOULDER[0] + sa * (UPPER_ARM + FOREARM), SHOULDER[1] - ca * (UPPER_ARM + FOREARM), 0.005];
/** Unit vectors of the right arm at rest: along it, and the direction its palm faces. */
export const ARM_DIR = [sa, -ca, 0], PALM_DIR = [-ca, -sa, 0];
/** A point on the right hand: a = metres from the wrist toward the fingertips, p = out of the palm, t = toward the thumb. */
export const handPoint = (a, p, t) => [WRIST[0] + ARM_DIR[0] * a + PALM_DIR[0] * p, WRIST[1] + ARM_DIR[1] * a + PALM_DIR[1] * p, WRIST[2] - t];
/** Head landmarks: y above the chin, z in front (-) or behind (+) the ears. */
export const CHIN = 1.565, EARS = -0.008, EYE = [0.0318, 0.1178, -0.0728];
const H = (x, y, z) => [x, CHIN + y, EARS + z];

const list = [], add = (name, parent, pos) => list.push({ name, parent, pos }), pair = (name, parent, [x, y, z], single) => { for (const [s, k] of [['L', -1], ['R', 1]]) add(name + s, single ? parent : parent + s, [x * k, y, z]); };
add('hips', null, [0, 0.98, 0.01]); add('spine', 'hips', [0, 1.1, 0.02]); add('chest', 'spine', [0, 1.26, 0.022]); add('neck', 'chest', [0, 1.475, 0.032]); add('head', 'neck', [0, 1.6, 0.006]);
add('jaw', 'head', H(0, 0.088, -0.002)); add('lipU', 'head', H(0, 0.06, -0.095)); add('lipD', 'jaw', H(0, 0.045, -0.092)); add('browC', 'head', H(0, 0.135, -0.085));
pair('brow', 'head', H(0.034, 0.138, -0.08), true); pair('lidU', 'head', H(...EYE), true); pair('lidD', 'head', H(...EYE), true); pair('eye', 'head', H(...EYE), true); pair('mouth', 'head', H(0.026, 0.0518, -0.086), true); pair('cheek', 'head', H(0.042, 0.07, -0.065), true);
pair('clav', 'chest', [0.03, 1.44, -0.01], true); pair('arm', 'clav', SHOULDER); pair('fore', 'arm', ELBOW); pair('twist', 'fore', [(ELBOW[0] + WRIST[0]) / 2, (ELBOW[1] + WRIST[1]) / 2, 0.005]); pair('hand', 'fore', WRIST);
pair('thuA', 'hand', handPoint(0.022, 0.008, 0.026)); pair('thuB', 'thuA', handPoint(0.058, 0.016, 0.051)); pair('indA', 'hand', handPoint(0.092, 0, 0.027)); pair('indB', 'indA', handPoint(0.134, 0, 0.03)); pair('finA', 'hand', handPoint(0.09, 0, -0.01)); pair('finB', 'finA', handPoint(0.134, 0, -0.012));
pair('thigh', 'hips', [0.105, 0.93, 0], true); pair('shin', 'thigh', [0.112, 0.5, -0.012]); pair('foot', 'shin', [0.118, 0.085, 0.018]); pair('toe', 'foot', [0.12, 0.028, -0.1]);
add('belly', 'spine', [0, 1.06, -0.06]); add('hat', 'head', H(0, 0.16, 0)); add('pack', 'chest', [0, 1.3, 0.15]); add('gun', null, [0, 0, 0]); add('bolt', 'gun', [0, 0, 0]); add('item', null, [0, 0, 0]); add('prop', null, [0, 0, 0]);
/** The arm that Gary cannot lower: shoulder lift, direction, twist and elbow bend, in radians. */
export const CAST_ARM = [1.42, 1.05, 0.55, 1.45];
export const BONES = list; export const BONE = Object.fromEntries(list.map((b, i) => [b.name, i]));

// ---------- cloth coordinates ----------
/** Unroll a rest-pose point: [degrees from the front (outward positive on limbs, to the right on the trunk), metres along]. The shader does the same. */
export const FRAMES = ['none', 'trunk', 'arm', 'leg', 'head'];
export function clothCoords(frame, x, y, z) {
  const D = 180 / Math.PI; if (frame === 'trunk') return [Math.atan2(x, -z) * D, y]; if (frame === 'head') return [Math.atan2(x, EARS - z) * D, y];
  const ax = Math.abs(x); if (frame === 'arm') { const px = ax - SHOULDER[0], py = y - SHOULDER[1]; return [Math.atan2(px * ca + py * sa, SHOULDER[2] - z) * D, px * sa - py * ca]; }
  if (frame === 'leg') { const k = 0.9 - y; return [Math.atan2(ax - 0.098 - 0.025 * k, 0.008 + 0.0086 * k - z) * D, y]; } return [0, 0];
}

// ---------- materials ----------
/** Colours that change from person to person, in the order the shader stores them. */
export const SLOTS = ['skin', 'jacket', 'accent', 'pants', 'vest', 'hat', 'hair', 'beard', 'boots', 'pack', 'shirt', 'gloves', 'frames'];
export const PATTERNS = ['plain', 'skin', 'eye', 'mouth', 'cloth', 'vest', 'hat', 'hair', 'leather', 'cast', 'gauze', 'lens', 'metal', 'wood', 'strip', 'knit', 'paper', 'bark', 'screen', 'food', 'rubber', 'camo', 'glow', 'straw', 'chart', 'waist', 'uniform'];
const R = (n, rgb, rough, pat, frame = 'none', tile = null, o = {}) => ({ n, slot: typeof rgb === 'string' ? rgb : null, rgb: typeof rgb === 'string' ? [1, 1, 1] : rgb, rough, pat, frame, tile, bump: o.bump ?? 1, spec: o.spec ?? 0.5 });
/** Every kind of surface. A vertex stores the index. rgb is linear albedo, or a slot name. */
export const REGIONS = [
  R('skin', 'skin', 0.5, 'skin', 'head', 'head'), R('body', 'skin', 0.55, 'plain'), R('hand', 'gloves', 0.6, 'plain'), R('eye', [0.72, 0.68, 0.64], 0.12, 'eye'), R('teeth', [0.62, 0.57, 0.46], 0.3, 'plain'), R('gums', [0.16, 0.028, 0.026], 0.35, 'plain'),
  R('jacket', 'jacket', 0.88, 'cloth', 'trunk', 'jacket'), R('sleeve', 'jacket', 0.88, 'cloth', 'arm', 'sleeve'), R('collar', 'jacket', 0.9, 'cloth'), R('shirt', 'shirt', 0.92, 'knit'),
  R('hips', 'pants', 0.9, 'waist', 'trunk', 'hips'), R('leg', 'pants', 0.9, 'cloth', 'leg', 'leg'), R('belt', [0.035, 0.018, 0.01], 0.55, 'leather'), R('buckle', [0.42, 0.36, 0.24], 0.35, 'metal'),
  R('boot', 'boots', 0.62, 'leather'), R('sole', [0.016, 0.015, 0.014], 0.9, 'rubber'), R('lace', [0.16, 0.11, 0.05], 0.85, 'plain'), R('sock', [0.3, 0.27, 0.22], 0.95, 'knit'),
  R('vest', 'vest', 0.72, 'vest', 'trunk', 'vest'), R('tee', 'jacket', 0.9, 'cloth', 'trunk', 'tee', { bump: 0.6 }), R('teeSleeve', 'jacket', 0.9, 'cloth', 'arm', null, { bump: 0.5 }),
  R('hat', 'hat', 0.88, 'hat', 'head'), R('brim', 'hat', 0.88, 'hat'), R('knit', 'hat', 0.95, 'knit', 'head'), R('band', [0.03, 0.02, 0.013], 0.6, 'leather'), R('straw', 'hat', 0.8, 'straw'),
  R('hair', 'hair', 0.55, 'hair', 'head'), R('beard', 'beard', 0.62, 'hair', 'head'), R('frame', 'frames', 0.3, 'plain'), R('lens', [0.6, 0.65, 0.7], 0.05, 'lens'), R('shade', [0.012, 0.012, 0.016], 0.06, 'lens'),
  R('pack', 'pack', 0.88, 'cloth'), R('strap', [0.03, 0.03, 0.028], 0.8, 'plain'), R('roll', [0.09, 0.1, 0.07], 0.9, 'cloth'),
  R('cast', [0.72, 0.71, 0.66], 0.85, 'cast', 'arm', 'cast'), R('legcast', [0.72, 0.71, 0.66], 0.85, 'cast', 'leg', 'cast'), R('gauze', [0.74, 0.7, 0.62], 0.95, 'gauze', 'head'), R('foam', [0.56, 0.42, 0.28], 0.95, 'plain'), R('sling', [0.09, 0.14, 0.3], 0.9, 'plain'),
  R('steel', [0.5, 0.51, 0.52], 0.28, 'metal'), R('rubber', [0.03, 0.03, 0.03], 0.85, 'rubber'), R('gunmetal', [0.028, 0.03, 0.034], 0.36, 'metal'), R('wood', [0.15, 0.068, 0.03], 0.42, 'wood'), R('polymer', [0.022, 0.022, 0.022], 0.7, 'plain'), R('wrap', [0.12, 0.12, 0.06], 0.9, 'camo'), R('brass', [0.6, 0.4, 0.12], 0.3, 'metal'),
  R('orange', [1, 0.2, 0.012], 0.75, 'plain'), R('bread', [0.52, 0.31, 0.12], 0.9, 'food'), R('ham', [0.62, 0.22, 0.17], 0.5, 'plain'), R('green', [0.13, 0.3, 0.035], 0.6, 'plain'), R('cheese', [0.8, 0.45, 0.05], 0.5, 'plain'), R('can', [0.62, 0.62, 0.6], 0.25, 'metal'), R('canprint', [0.02, 0.1, 0.3], 0.35, 'plain'),
  R('black', [0.012, 0.012, 0.014], 0.3, 'plain'), R('screen', [0.1, 0.16, 0.22], 0.1, 'screen'), R('bark', [0.46, 0.38, 0.29], 0.85, 'bark'), R('paper', [0.62, 0.6, 0.5], 0.9, 'paper'), R('mallow', [0.82, 0.78, 0.7], 0.85, 'food'), R('cork', [0.36, 0.2, 0.1], 0.9, 'plain'), R('white', [0.7, 0.7, 0.68], 0.5, 'plain'),
  R('strip', 'jacket', 0.95, 'strip'), R('uniform', 'jacket', 0.88, 'uniform', 'trunk', 'jacket', { bump: 0.8 }), R('uniformSleeve', 'jacket', 0.88, 'uniform', 'arm', 'sleeve', { bump: 0.7 }), R('badge', [0.65, 0.47, 0.16], 0.3, 'metal'), R('patch', [0.08, 0.13, 0.07], 0.9, 'plain'), R('red', [0.42, 0.03, 0.02], 0.4, 'plain'), R('fish', [0.32, 0.36, 0.3], 0.25, 'metal'),
  R('limb', [0.016, 0.017, 0.018], 0.35, 'plain'), R('vane', [0.45, 0.8, 0.02], 0.6, 'plain'), R('glow', [0.95, 0.93, 0.88], 0.5, 'glow'), R('thermos', [0.02, 0.06, 0.035], 0.4, 'metal'), R('enamel', [0.05, 0.1, 0.22], 0.22, 'plain'), R('coffee', [0.025, 0.012, 0.006], 0.08, 'plain'), R('chart', [0.62, 0.62, 0.5], 0.85, 'chart'), R('tongue', [0.3, 0.075, 0.07], 0.35, 'plain'), R('ribbon', 'accent', 0.8, 'plain'), R('plastic', [0.66, 0.66, 0.63], 0.4, 'plain'), R('fleece', [0.55, 0.52, 0.45], 0.95, 'plain'),
];
export const REG = Object.fromEntries(REGIONS.map((r, i) => [r.n, i]));
