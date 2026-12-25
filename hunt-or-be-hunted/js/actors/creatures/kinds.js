// Per-species facts that are not in the baked mesh: how the coat shades, how the legs are built and how the animal gets about.
// jaw: how far it drops (p.jaw = 1), ajar: how far open it was sculpted, curl: how far the upper lip lifts.
// Speeds in the gait tables are for a leg of 1.3 m and are rescaled for shorter ones.

/** Left and right leg for each of [fore, hind]: {bones, kind, toe, heel} with the sculpted foot positions filled in. toe, heel: how far the foot rolls. */
const pairs = (...defs) => (pack) => defs.flatMap((d, i) => [-1, 1].map((s) => ({ ...d, bones: d.bones.map((b) => b + (s < 0 ? 'L' : 'R')), foot: [pack.meta.feet[i][0] * s, 0, pack.meta.feet[i][1]] })));
const hoofs = (toe, heel) => pairs({ bones: ['scap', 'hum', 'rad', 'mc', 'toe'], kind: 'fore', toe: toe[0], heel }, { bones: ['fem', 'tib', 'mt', 'htoe'], kind: 'hind', toe: toe[1], heel });
/** Walk: left hind, left fore, right hind, right fore. Trot: diagonals. Run: both hinds, both fores, then all four off the ground. Order: FL FR HL HR. */
const HOOVED = { walk: 2.0, trot: 7.3, walkOff: [0.25, 0.75, 0, 0.5], trotOff: [0.5, 0, 0, 0.5], runOff: [0.3, 0.42, 0, 0.1], stride: [[0.2, 1.0], [0.8, 1.55], [1.5, 1.95], [2.2, 2.35], [4, 3.0], [7.3, 3.7], [9, 4.2], [12, 5.0], [15, 5.7]], duty: [[0.2, 0.74], [1.5, 0.63], [2.2, 0.5], [4, 0.41], [7.3, 0.35], [9, 0.3], [15, 0.21]], lift: [0.12, 0.2, 0.2], flex: [0.95, 1.35, 1.6] };
const moose = { family: 'moose', proud: 1, supple: 1, jaw: 0.48, ajar: 0.31, curl: 0.5, lid: 0.78, tilt: 0.576, ear: [0.12, -0.55, 0.32], earBack: [-0.35, 0.75, -0.75], legs: hoofs([0.07, 0.065], 0.05), gait: HOOVED };
/** The wolf lopes on fewer, longer strides and gallops with hind and fore feet landing one after the other. */
const LOPING = { ...HOOVED, long: 1.12, walk: 2.1, trot: 6.2, runOff: [0.42, 0.3, 0, 0.1], lift: [0.1, 0.16, 0.2], flex: [0.8, 1.15, 1.5] };
/** A bear ambles, then goes straight to a bounding gallop. */
const ROLLING = { ...HOOVED, long: 1.05, walk: 3.4, trot: 3.4, noTrot: true, runOff: [0.4, 0.5, 0, 0.09], lift: [0.13, 0.15, 0.2], flex: [0, 0, 0], stride: [[0.2, 0.8], [0.8, 1.35], [1.5, 1.8], [2.2, 2.1], [3.4, 2.6], [4, 3.0], [7.3, 3.7], [9, 4.2], [15, 5.5]] };
/** Four human legs. The man at the back is an eighth of a stride behind and catching up. */
const SHUFFLE = { ...HOOVED, long: 1.1, walk: 3.4, trot: 3.4, noTrot: true, walkOff: [0, 0.5, 0.14, 0.64], runOff: [0, 0.5, 0.19, 0.69], lift: [0.1, 0.12, 0.2], flex: [0, 0, 0], duty: [[0.2, 0.7], [1.5, 0.6], [3.4, 0.5], [5, 0.38], [15, 0.28]] };
const mooseCoat = { hair: 0.082, lie: 0.86, sheen: 1, scale: 1, root: 0.34, relief: 1, grizzle: 0.5, iris: [0.032, 0.015, 0.008], round: 0 };

export const KINDS = {
  bull: { ...moose, g: 1, legLen: 1.3, coat: mooseCoat, body: { shoulderZ: -0.6, hipZ: 0.64, float: 1.82, swim: [0.34, 0.42] } },
  cow: { ...moose, g: 0.93, legLen: 1.2, coat: { ...mooseCoat, hair: 0.074, grizzle: 0.4 }, body: { shoulderZ: -0.56, hipZ: 0.68, float: 1.66, swim: [0.34, 0.42] } },
  calf: { ...moose, g: 0.52, legLen: 0.76, coat: { ...mooseCoat, hair: 0.052, scale: 1.25, grizzle: 0.25, root: 0.5 }, body: { shoulderZ: -0.29, hipZ: 0.35, float: 0.98, swim: [0.3, 0.4] } },
  wolf: {
    family: 'wolf', proud: 0.8, supple: 1.5, jaw: 0.7, ajar: 0.36, curl: 0.24, lid: 0.95, tilt: 0.22, ear: [0.1, -0.5, 0.1], earBack: [-0.75, 0.55, -0.35], legs: hoofs([0.05, 0.05], 0.03), gait: LOPING, g: 0.42, legLen: 0.56,
    coat: { hair: 0.062, lie: 0.8, sheen: 0.9, scale: 1.5, root: 0.42, relief: 1, grizzle: 0.9, iris: [0.36, 0.2, 0.045], round: 1 }, body: { shoulderZ: -0.35, hipZ: 0.285, float: 0.66, swim: [0.2, 0.2], sit: [0.62, 0.52] },
  },
  bear: {
    family: 'bear', proud: 0.7, supple: 1.2, jaw: 0.72, ajar: 0.4, curl: 0.2, lid: 0.9, tilt: 0.32, ear: [0.05, -0.35, 0.05], earBack: [-0.4, 0.4, -0.45], gait: ROLLING, g: 0.75, legLen: 0.76,
    legs: pairs({ bones: ['scap', 'hum', 'rad', 'paw'], kind: 'plant', scap: true, bend: -1, toe: 0.075, heel: 0.06 }, { bones: ['fem', 'tib', 'foot'], kind: 'plant', bend: 1, toe: 0.09, heel: 0.12 }),
    coat: { hair: 0.092, lie: 0.74, sheen: 0.8, scale: 0.95, root: 0.4, relief: 1.15, grizzle: 0.55, iris: [0.05, 0.022, 0.01], round: 1 }, body: { shoulderZ: -0.48, hipZ: 0.5, float: 1.02, swim: [0.1, 0.12], sit: [0.95, 0.62], reach: 1.2 },
  },
  costume: {
    family: 'costume', proud: 0.4, supple: 1.4, jaw: 0, curl: 0, lid: 0, tilt: 0, ear: [0.1, -0.2, 0.2], earBack: [0, 0, 0], gait: SHUFFLE, g: 0.7, legLen: 0.82,
    legs: pairs({ bones: ['fThigh', 'fShin', 'fBoot'], kind: 'plant', bend: 1, root: 'chest', toe: 0.12, heel: 0.1 }, { bones: ['bThigh', 'bShin', 'bBoot'], kind: 'plant', bend: 1, toe: 0.12, heel: 0.1 }),
    coat: { hair: 0, lie: 0, sheen: 0, scale: 1, root: 1, relief: 0.6, grizzle: 0, iris: [0, 0, 0], round: 0 }, body: { shoulderZ: -0.42, hipZ: 0.8, float: 1.05, swim: [0, 0] },
  },
};
