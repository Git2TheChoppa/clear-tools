// The price on your head, and what you did to earn it. Used on the wanted flyer, in the paper and when the reward goes up.
/** What the town adds to the money. [respect needed, thing] */
export const EXTRAS = [
  [0, 'a firm handshake'], [350, 'a ham'], [1100, 'a second, larger ham'], [2000, 'a used canoe'], [3200, 'store credit at Dale\'s Bait & Tackle'], [4800, 'a better canoe'], [7000, 'naming rights to the bridge'], [10000, 'a parade'], [14000, 'Gary'], [20000, 'the town'],
];
const times = (n) => (n === 1 ? 'one count' : `${n} counts`);
/** Best first. `on` gets the tally of the whole life and says how strong the case is; 0 leaves it off the flyer. */
export const CHARGES = [
  { on: (t) => (t.hunters ? 100 : 0), text: (t) => `Launching a licensed hunter, ${times(t.hunters)}` },
  { on: (t) => (t.best > 22 ? 90 : 0), text: (t, u) => `Moving ${(t.bestName || 'a man').replace(/^The /, 'the ')} ${u.dist(t.best)} without consent` },
  { on: (t) => (t.days > 1 ? 61 : 0), text: (t) => `Declining to be shot, ${t.days} seasons running` },
  { on: (t) => (t.loot.includes('sign') ? 88 : 0), text: () => 'Crossing, while wearing the sign' },
  { on: (t) => (t.loot.includes('cap') ? 30 : 0), text: () => 'Theft of a hat that meant something to Gary' },
  { on: (t) => (t.loot.includes('cooler') ? 74 : 0), text: () => 'Grand theft, beer' },
  { on: (t) => (t.loot.includes('pants') ? 80 : 0), text: () => 'Possession of pants. Not his' },
  { on: (t) => (t.loot.includes('cone') ? 60 : 0), text: () => 'Impersonating a road' },
  { on: (t) => (t.loot.includes('disco') ? 86 : 0), text: () => 'Operating a disco ball without a permit' },
  { on: (t) => (t.loot.includes('ring') ? 58 : 0), text: () => 'Wearing a flotation device in a no-swimming area' },
  { on: (t) => (t.loot.includes('phone') ? 40 : 0), text: () => 'Not returning 41 calls from somebody\'s mother' },
  { on: (t) => (t.stills > 1 ? 62 + Math.min(12, t.stills) : 0), text: (t) => `Impersonating a tree, ${times(t.stills)}` },
  { on: (t) => (t.bowls ? 64 + t.bowls * 2 : 0), text: (t) => `Using a hunter to hit a hunter, ${times(t.bowls)}` },
  { on: (t) => (t.licks > 1 ? 58 + Math.min(20, t.licks) : 0), text: (t) => `Licking parked cars, ${t.licks} counts. He was slow about it` },
  { on: (t) => (t.smashed > 3 ? 45 + Math.min(20, t.smashed) : 0), text: (t) => `Ruining ${t.smashed} pieces of perfectly good equipment` },
  { on: (t) => (t.apples ? 72 : 0), text: () => 'Being drunk in charge of antlers' },
  { on: (t) => (t.wallow ? 44 : 0), text: () => 'Public wallowing' },
  { on: (t) => (t.goose ? 78 : 0), text: (t) => `Striking a goose${t.goose > 1 ? `, ${times(t.goose)}` : ''}. The goose is not pressing charges. The goose has its own plans` },
  { on: (t) => (t.cows > 1 ? 52 : 0), text: () => 'Slow dancing in a protected wetland' },
  { on: (t) => (t.deflects ? 66 : 0), text: (t) => `Returning a bullet to its owner${t.deflects > 1 ? `, ${times(t.deflects)}` : ''}` },
  { on: (t) => (t.bonks > 3 ? 36 : 0), text: (t) => `Assaulting ${t.bonks} trees` },
  { on: (t) => (t.bellows > 5 ? 34 : 0), text: () => 'Yelling' },
  { on: (t) => (t.wet > 60 ? 28 : 0), text: () => 'Swimming after hours' },
  { on: () => 4, text: () => 'Loitering, with intent' }, { on: () => 3, text: () => 'Being there when Gary arrived' }, { on: () => 2, text: () => 'Eating the evidence' },
];
export const COAT = { white: 'White. You will see him. It will not help', black: 'Black', red: 'Reddish brown', grey: 'Grey', none: 'Brown' };
export const SMALL = {
  issued: ['Issued by the Loon Lake Sheriff, and separately by Gary', 'Issued by the Loon Lake Sheriff, whose car this was', 'Issued by the Loon Lake Sheriff, from upstairs', 'Issued by the Town of Loon Lake. Meeting moved indoors'],
  warning: ['Do not approach. He will approach you.', 'Do not run. He is faster. Do not stay, either.', 'Do not play dead. He does not check.', 'Do not offer him a sandwich. He will come back.', 'He cannot see you. That is not the comfort it sounds like.'],
  tab: 'MOOSE  555-0142', agency: 'LOON LAKE SHERIFF', plea: ['He was offered a phone call. He ate the phone.', 'He declined a lawyer. The lawyer was relieved.', 'Height chart later repaired.', 'Fingerprints were attempted.'],
};
