// Traits a cow carries and passes to calves. A calf inherits one from each parent, with a small chance of a wild mutation.
export const GENES = [
  { id: 'big', name: 'Big Boned', mul: { launch: 1.08 }, add: { hp: 15 }, desc: 'The bones are, in fact, big.', scale: 1.06 },
  { id: 'swift', name: 'Long Legged', mul: { speed: 1.1 }, desc: 'Ninety percent leg. The rest is worry.', scale: 1.03 },
  { id: 'quiet', name: 'Soft Footed', mul: { quiet: 0.7, stealth: 0.9 }, desc: 'Has never been heard entering a room.' },
  { id: 'pretty', name: 'Good Hair', add: { musk: 15 }, desc: 'Cows ask who does it. It is mud.' },
  { id: 'greedy', name: 'Bottomless', mul: { heal: 1.4 }, desc: 'Four stomachs, all of them empty.' },
  { id: 'hard', name: 'Hard Headed', mul: { armor: 0.88, windup: 1.15 }, desc: 'Confirmed by several trees.' },
  { id: 'nosy', name: 'Enormous Nose', mul: { sniff: 1.4 }, desc: 'Arrives a full second before he does.' },
  { id: 'rack', name: 'Heavy Rack', mul: { toss: 1.15, reach: 1.12 }, desc: 'Cannot use doors. Has never seen a door.', antler: 1.15 },
];
export const MUTATIONS = [
  { id: 'albino', name: 'Ghost Moose', add: { musk: 22 }, mul: { stealth: 1.2, xp: 1.2 }, desc: 'White as snow. Subtle as a bus.', coat: 'white' },
  { id: 'tiny', name: 'Pocket Moose', mul: { speed: 1.2, stealth: 0.7, launch: 0.95 }, desc: 'Fun-sized. Not fun for them.', scale: 0.78 },
  { id: 'giant', name: 'Prehistoric', mul: { launch: 1.25, speed: 0.95, stealth: 1.15 }, add: { hp: 40 }, desc: 'A museum has called. Twice.', scale: 1.22 },
  { id: 'melan', name: 'Midnight', mul: { stealth: 0.75 }, add: { musk: 8 }, desc: 'Black as a boot. Same smell.', coat: 'black' },
];
