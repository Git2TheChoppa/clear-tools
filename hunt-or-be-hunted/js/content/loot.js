// Things that get snagged on your antlers. Every item is worn, visible in first person, and does something.
// from: which hunters it can come off (props name their own loot when smashed). id doubles as the model key in actors/loot.js. noun: what goes after "a" in a sentence.
export const LOOT = [
  { id: 'cap', from: ['gary', 'rookie'], name: "Gary's Orange Cap", noun: 'hunting cap', rarity: 'common', flag: ['orange'], add: { hesitate: 0.35 }, desc: 'Hunters are trained not to shoot at orange. Thank you, Gary.', effect: 'Hunters hesitate before firing' },
  { id: 'lights', name: 'Christmas Lights', noun: 'string of lights', rarity: 'rare', add: { musk: 18 }, flag: ['glow'], desc: 'You did not steal them. The porch was low.', effect: '+18 Musk. You are easier to see at night' },
  { id: 'chair', from: ['terry', 'camper'], name: 'Lawn Chair', noun: 'lawn chair', rarity: 'common', add: { pan: 1 }, desc: 'Load-bearing patio furniture.', effect: 'Blocks one bullet from the front each day' },
  { id: 'pan', from: ['dale', 'tracker'], name: 'Cast-Iron Skillet', noun: 'skillet', rarity: 'rare', mul: { armor: 0.85 }, add: { pan: 1 }, desc: 'Never wash it. You were not going to.', effect: 'Take 15% less damage, block one frontal bullet a day' },
  { id: 'net', from: ['caller', 'deb'], name: 'Camo Netting', noun: 'camouflage net', rarity: 'common', mul: { stealth: 0.75 }, desc: 'Now you cannot find yourself either.', effect: '25% harder to spot' },
  { id: 'cowbell', from: ['caller', 'kyles'], name: 'Cowbell', noun: 'cowbell', rarity: 'common', mul: { xp: 1.2, quiet: 1.5 }, desc: 'They will hear you coming. That is rather the idea.', effect: '+20% Respect. You are louder' },
  { id: 'tire', name: 'Tire Swing', noun: 'tire swing', rarity: 'rare', mul: { launch: 1.14, speed: 0.97 }, desc: 'Somewhere a child is furious.', effect: '+14% launch power' },
  { id: 'cone', from: ['ranger'], name: 'Traffic Cone', noun: 'traffic cone', rarity: 'common', mul: { xp: 1.12 }, desc: 'Finally, some authority.', effect: '+12% Respect' },
  { id: 'nest', name: 'A Bird Named Kevin', noun: 'nest with a bird in it', rarity: 'rare', flag: ['kevin'], desc: 'He moved in. No relation to the other Kevin.', effect: 'Kevin chirps when somebody aims at you' },
  { id: 'phone', from: ['chad', 'rookie', 'camper'], name: 'Cracked Phone', noun: 'cracked phone', rarity: 'rare', flag: ['radar'], desc: 'Three percent battery. 41 missed calls from Mom.', effect: 'Hunters show on the compass' },
  { id: 'ring', from: ['camper'], name: 'Duck Floatie', noun: 'duck floatie', rarity: 'common', mul: { swim: 1.5 }, desc: 'Majestic.', effect: 'Swim 50% faster' },
  { id: 'cooler', from: ['terry', 'dale'], name: 'Beer Cooler', noun: 'beer cooler', rarity: 'rare', mul: { heal: 1.35 }, add: { hp: 10 }, desc: 'Contains one (1) worm.', effect: 'Food heals 35% more, +10 health' },
  { id: 'hammock', name: 'Hammock', noun: 'hammock', rarity: 'common', mul: { regen: 1.25 }, desc: 'It was occupied.', effect: 'Stamina returns 25% faster' },
  { id: 'sign', name: 'MOOSE CROSSING Sign', noun: 'road sign', rarity: 'legendary', mul: { chargeSpeed: 1.1, launch: 1.1, xp: 1.1 }, desc: 'You are crossing. You are very cross.', effect: '+10% charge speed, launch and Respect' },
  { id: 'disco', from: ['chad'], name: 'Disco Ball', noun: 'disco ball', rarity: 'legendary', add: { musk: 25, hesitate: 0.3 }, flag: ['glow'], desc: 'The party is wherever you are standing.', effect: '+25 Musk. Dazzles anyone aiming at you' },
  { id: 'trap', from: ['poacher', 'tracker'], name: 'Sprung Bear Trap', noun: 'bear trap', rarity: 'rare', mul: { kick: 1.2, launch: 1.08 }, desc: 'It bit you. You kept it.', effect: '+8% launch, +20% kick' },
  { id: 'wreath', name: 'Holiday Wreath', noun: 'wreath', rarity: 'common', add: { musk: 10 }, desc: 'Festive. Edible. Slightly eaten.', effect: '+10 Musk' },
  { id: 'pants', from: ['rookie', 'camper', 'terry', 'kyles', 'poacher'], name: "Somebody's Pants", noun: 'pair of pants', rarity: 'common', mul: { xp: 1.08 }, add: { hesitate: 0.15 }, desc: 'He left in a hurry. They did not.', effect: 'Hunters lose focus. +8% Respect' },
];
