// The valley, hand-placed. Units are metres. North = -Z, East = +X. Still water sits at y = 0.
// Everything that needs a location (AI, props, quests, map screen) reads it from here.
export const WORLD = { half: 520, size: 1040, res: 521, cell: 2, play: 455 };   // play = radius the player is kept inside

export const LAKE = { x: 10, z: 20, a: 128, b: 78, rot: 0.2, depth: 7.5 };
export const ISLAND = { x: 46, z: 6, r: 15, h: 2.4 };

/** Snaggletooth Creek comes in from the north-east, drops from y=10 to the lake, and leaves flat to the south-west. */
export const RIVER_IN = { w: 5.2, pts: [[345, -520, 11], [268, -405, 8.2], [238, -300, 5.8], [192, -215, 3.6], [152, -150, 2.0], [128, -96, 0.8], [98, -44, 0]] };
export const RIVER_OUT = { w: 6.0, pts: [[-88, 66, 0], [-140, 122, 0], [-165, 186, 0], [-214, 250, 0], [-232, 330, 0], [-292, 412, 0], [-335, 520, 0]] };

/** Sawmill Road: gravel, two wheel ruts, runs east edge -> cabin -> campground -> bridge -> west edge. */
export const ROAD = { w: 2.7, pts: [[520, 30], [440, 22], [360, 40], [290, 30], [232, 28], [190, 62], [160, 118], [112, 178], [52, 224], [-20, 236], [-90, 214], [-165, 188], [-240, 200], [-330, 214], [-420, 236], [-520, 250]] };

/** Territory 0 is yours from birth. The other seven each have a resident bull. */
export const TERRITORIES = [
  { id: 0, key: 'lake',     name: 'Loon Lake',        x: 10,   z: 5,    forest: 0.50, decid: 0.40, grass: 0.55, perk: 'Home' },
  { id: 1, key: 'meadow',   name: 'The Big Meadow',   x: -290, z: -20,  forest: 0.05, decid: 0.75, grass: 1.00, bonus: { mul: { speed: 1.08 } }, perk: 'Room to run: +8% speed' },
  { id: 2, key: 'cathedral',name: 'Birch Cathedral',  x: -270, z: 310,  forest: 0.72, decid: 0.95, grass: 0.55, bonus: { mul: { xp: 1.1 } }, perk: 'A better class of forest: +10% Respect' },
  { id: 3, key: 'spruce',   name: 'Blackspruce',      x: -10,  z: -300, forest: 0.96, decid: 0.04, grass: 0.20, bonus: { mul: { stealth: 0.88 } }, perk: 'Dark in there: 12% harder to spot' },
  { id: 4, key: 'ridge',    name: 'Widowmaker Ridge', x: -292, z: -292, forest: 0.40, decid: 0.10, grass: 0.45, bonus: { mul: { launch: 1.1 } }, perk: 'King of the hill: +10% launch power' },
  { id: 5, key: 'burn',     name: 'The Burn',         x: 325,  z: -235, forest: 0.30, decid: 0.30, grass: 0.80, bonus: { mul: { armor: 0.92 } }, perk: 'Fireproof, mostly: 8% less damage' },
  { id: 6, key: 'bog',      name: 'Mosquito Bog',     x: 295,  z: 265,  forest: 0.22, decid: 0.15, grass: 0.75, bonus: { mul: { heal: 1.25, swim: 1.2 } }, perk: 'All you can eat: food heals 25% more' },
  { id: 7, key: 'pines',    name: 'Whispering Pines', x: 30,   z: 330,  forest: 0.62, decid: 0.15, grass: 0.40, bonus: { add: { slots: 1 } }, perk: 'So much garbage: +1 antler slot' },
];

/** Named spots. r = clearing radius with no trees, flat = blend radius for flattened ground (0 = leave alone). */
export const PLACES = {
  start:      { x: -122, z: -88,  r: 9,  flat: 0,  name: 'The Shore' },
  garyLog:    { x: -101, z: -61,  r: 9,  flat: 0,  name: "Gary's lunch log" },
  cabin:      { x: 236,  z: -4,   r: 24, flat: 20, name: "Gary's cabin" },
  camp:       { x: 28,   z: 268,  r: 34, flat: 32, name: 'Whispering Pines Campground' },
  dock:       { x: 14,   z: 104,  r: 10, flat: 0,  name: 'The dock' },
  bridge:     { x: -165, z: 188,  r: 12, flat: 0,  name: 'Two-Plank Bridge' },
  orchard:    { x: -212, z: 112,  r: 26, flat: 14, name: 'The old orchard' },
  tower:      { x: -300, z: -318, r: 14, flat: 10, name: 'Fire lookout' },
  lookout:    { x: -238, z: -246, r: 12, flat: 0,  name: 'Widowmaker Lookout' },
  sawmill:    { x: 372,  z: 84,   r: 28, flat: 24, name: 'The dead sawmill' },
  burncamp:   { x: 318,  z: -262, r: 15, flat: 10, name: 'Burn camp' },
  throne:     { x: 46,   z: 6,    r: 9,  flat: 0,  name: 'Throne Rock' },
};
/** Mud wallows: roll here for Musk. */
export const WALLOWS = [[222, 196], [-176, -62], [58, -178], [-118, 262], [262, -128]].map(([x, z], i) => ({ id: i, x, z, r: 4.2 }));
/** Tree stands: a hunter 5 m up a stout trunk. Ram the trunk. */
export const STANDS = [[-62, -212], [96, -262], [-206, -148], [352, -92], [196, 176], [-128, 336], [-352, 118]].map(([x, z], i) => ({ id: i, x, z }));
/** Where trucks park and hunting parties walk in from. */
export const PULLOFFS = [[396, 36, 0.1], [214, 40, 0.9], [142, 136, 0.9], [-58, 224, -0.25], [-292, 206, 0.1], [-430, 238, 0.2]].map(([x, z, yaw], i) => ({ id: i, x, z, yaw }));

export const dayName = ['Autumn', 'Winter', 'Spring', 'Summer'];
