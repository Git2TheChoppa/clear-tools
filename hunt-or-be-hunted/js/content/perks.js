// Instincts: pick one of three on level-up. mul multiplies a mod, add adds to it, flag switches a behaviour on.
// Mods and flags are listed in game/progression.js (BASE). Keep names short, descriptions one deadpan line plus the real effect.
export const PERKS = [
  // --- common ---
  { id: 'thick', name: 'Thick Hide', rarity: 'common', max: 3, add: { hp: 25 }, desc: 'It is mostly gristle.', effect: '+25 max health' },
  { id: 'hooves', name: 'Leg Day', rarity: 'common', max: 3, mul: { speed: 1.1, stamina: 0.92 }, desc: 'All four of them, every day.', effect: '+10% speed, cheaper sprints' },
  { id: 'lift', name: 'Lift With Your Neck', rarity: 'common', max: 4, mul: { launch: 1.12 }, desc: 'Doctors hate him. Hunters also.', effect: '+12% launch power' },
  { id: 'lungs', name: 'Big Lungs', rarity: 'common', max: 2, mul: { regen: 1.35, breath: 1.6 }, desc: 'Breathes like a broken accordion.', effect: 'Stamina returns 35% faster, dive longer' },
  { id: 'nosy', name: 'Nosy', rarity: 'common', max: 2, mul: { sniff: 1.45 }, desc: 'Forty percent of you is nose.', effect: '+45% scent range' },
  { id: 'seconds', name: 'Second Helping', rarity: 'common', max: 2, mul: { heal: 1.6 }, desc: 'And thirds. It is a big shrub.', effect: 'Food heals 60% more' },
  { id: 'tiptoe', name: 'Tippy Hooves', rarity: 'common', max: 2, mul: { quiet: 0.6 }, desc: 'Half a ton of nothing to hear.', effect: '40% quieter' },
  { id: 'paw', name: 'Short Fuse', rarity: 'common', max: 2, mul: { windup: 1.45 }, desc: 'Went from zero to moose.', effect: 'Charge winds up 45% faster' },
  { id: 'kick', name: 'Mule Envy', rarity: 'common', max: 2, mul: { kick: 1.4 }, desc: 'Never stand behind a moose. Or in front.', effect: '+40% back-kick power' },
  { id: 'cologne', name: 'Eau de Swamp', rarity: 'common', max: 2, add: { musk: 14 }, desc: 'Notes of pond, notes of worse.', effect: '+14 Musk. Cows notice' },
  { id: 'dive', name: 'Submoosible', rarity: 'common', max: 1, mul: { swim: 1.6, breath: 2 }, desc: 'Moose really can dive six metres. Look it up.', effect: 'Swim 60% faster, hold breath twice as long' },
  // --- rare ---
  { id: 'plow', name: 'Freight Train', rarity: 'rare', max: 1, flag: ['plow'], mul: { chargeTime: 1.15 }, desc: 'Has never once stopped to exchange insurance.', effect: 'Charges go straight through people' },
  { id: 'bowl', name: 'League Night', rarity: 'rare', max: 1, mul: { bowl: 2.4 }, desc: 'Every hunter is also ammunition.', effect: 'Launched hunters flatten other hunters' },
  { id: 'tree', name: 'You Are a Tree', rarity: 'rare', max: 1, flag: ['treeform'], desc: 'Tall. Brown. Branches. Nobody checks.', effect: 'Stand still and you all but vanish' },
  { id: 'wifi', name: 'Antler Wi-Fi', rarity: 'rare', max: 1, flag: ['radar'], desc: 'Antlers really do work as hearing aids.', effect: 'Hunters show on the compass when they move' },
  { id: 'steer', name: 'Power Steering', rarity: 'rare', max: 1, mul: { steer: 1.8, chargeTime: 1.1 }, desc: 'Corners like it is on rails. It is not.', effect: 'Turn 80% harder mid-charge' },
  { id: 'dad', name: 'Dad Strength', rarity: 'rare', max: 1, flag: ['dad'], desc: 'You would lift a car. Or a guy. Probably a guy.', effect: '+8% launch for every calf you have' },
  { id: 'adrenal', name: 'Oh, It Is On', rarity: 'rare', max: 1, flag: ['adrenal'], desc: 'Getting shot is just pre-workout.', effect: 'Taking a hit refills stamina and speeds you up' },
  { id: 'timber', name: 'Deforestation', rarity: 'rare', max: 1, mul: { timber: 1.75 }, desc: 'The trees started it.', effect: 'Charge through much thicker trees' },
  { id: 'hoard', name: 'Trash Rack', rarity: 'rare', max: 2, add: { slots: 2 }, desc: 'If it dangles, it is yours.', effect: '+2 antler slots' },
  { id: 'toss', name: 'Good Follow-Through', rarity: 'rare', max: 1, mul: { toss: 1.35 }, desc: 'Keep your eye on the ball. The ball is Gary.', effect: 'Perfect tosses go 35% harder' },
  // --- legendary ---
  { id: 'doom', name: 'Bellow of Doom', rarity: 'legendary', max: 1, flag: ['doom'], desc: 'It is a love song. They do not hear it that way.', effect: 'Bellowing makes nearby hunters drop their guns and run' },
  { id: 'return', name: 'Return to Sender', rarity: 'legendary', max: 1, flag: ['deflect', 'returnFire'], desc: 'Paddle-shaped antlers. Do the maths.', effect: 'Bullets bounce off your lowered rack, straight back' },
  { id: 'wreck', name: 'Moosetang', rarity: 'legendary', max: 1, mul: { chargeSpeed: 1.25, launch: 1.2, chargeTime: 1.2 }, desc: 'Recalled in eleven states.', effect: 'Charge 25% faster, launch 20% harder' },
  { id: 'moon', name: 'Moon Shot', rarity: 'legendary', max: 1, mul: { launch: 1.35 }, flag: ['moon'], desc: 'NASA has asked you to stop.', effect: '+35% launch. They hang there a while' },
];
