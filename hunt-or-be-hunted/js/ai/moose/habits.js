// What makes each resident bull himself: one row each, keyed by territory number (RIVALS in content/names.js). His habit is the rule you have to work out,
// the joke, and the way he flies.
//   rung      how far up the ladder he stands. He starts nothing with somebody who has not beaten nearly that many yet
//   tines, least    how many points of antler he can lose before he has none left, and how many he keeps however often he has beaten you today
//   warn, paws     seconds he digs before he comes, and how often his hoof goes down in that time: one drum each, so he can be fought by ear
//   speed, window, leads    m/s; how many seconds before he reaches you he stops steering, which is when a step aside always works; whether he aims at where you are going
//   open, tugs     seconds he cannot defend himself afterwards, and how often he pulls in that time (so you can count along)
//   rest      seconds he stands there before he digs again
//   lean, breath   antlers locked: ground he wins per second while he leans, and how long one of his breaths takes
//   fly       how heavy he is in the air. Bigger numbers, shorter flights
//   runs, again    comes so many times before he stops to breathe, and digs only this long in between
//   scent     what your nose says about him
//   cut       what he starts to say while you wind up for the last one, and how he finishes it lying down
//   over      what he says to your face when you are the one lying there;  exit: what he says when he leaves
export const HABITS = {
  1: { // Kevin hides. If he cannot see it, it is not happening
    rung: 1, tines: 3, least: 1, warn: 1.35, paws: 3, speed: 9.5, window: 9, open: 2.4, tugs: 3, rest: 1.1, lean: 0.5, breath: 1, patient: true, fly: 1.35,
    blind: true, shy: true, waits: true,
    scent: ['Milk.', 'Cologne. Not his.', 'He has practised this in a puddle.'],
    cut: ['Tell me when it is-', '...over?'], over: ['I won? Do not tell my mom.', 'Are you dead? Please do not be dead.', 'Do I get a certificate?'], exit: ['I know where I am going.'],
    says: { shy: ['NOT THE HORNS.', 'I was not ready. That one was practice.', 'Is it over?'], hit: ['Time out. TIME OUT.', 'My antler. My ANTLER.', 'That is not fair. You are OLD.'] },
  },
  2: { // Lars must be even
    rung: 2, tines: 4, least: 2, warn: 1.2, paws: 3, speed: 10, window: 0.8, leads: true, open: 2, tugs: 3, rest: 0.9, lean: 0.8, breath: 0.95, fly: 1.7,
    vain: true, waits: true,
    scent: ['Birch sap. In the hair.', 'Mud, applied in layers.', 'He has been looking into that puddle since dawn.'],
    cut: ['Make sure you get my-', '...good side.'], over: ['Do not blink. I am in there.', 'Hold still. You are my best mirror yet.'], exit: ['Tell the puddle goodbye.'],
    says: { vain: ['Are they still even? Be honest.', 'Hold on. Hold on.', 'Nobody move.'], even: ['There. Even.'], angry: ['NOT the FACE.', 'I said NOT the FACE.'], hit: ['My good side. Both of them.', 'Do you know how long this took?'] },
  },
  7: { // Doug sits
    rung: 2, tines: 3, least: 2, warn: 1, paws: 0, speed: 5, window: 1, turn: 0.6, open: 3, tugs: 0, rest: 0.7, lean: 2.4, breath: 1.1, fly: 8,
    strolls: true, runs: 2, sits: true, waits: true,
    scent: ['Hot dog buns.', 'The bag they came in.', 'Mustard. He is at peace.'],
    cut: ['I have not finished my-', '...bun.'], over: ['I said I would.', 'You are quite comfortable, actually.'], exit: ['Is there food at yours?'],
    says: { stroll: ['I am just going to lean.', 'Do not mind me.', 'Excuse my stomach.'], sits: ['One moment. My legs.', 'I have not run since June.', 'This is a rest. It is part of it.'], hit: ['I was SITTING.', 'Mind the bun.'] },
  },
  6: { // Steve is slippery. There is a frog on him, and it always knows first
    rung: 3, tines: 4, least: 3, warn: 1.2, paws: 3, speed: 10.2, window: 0.7, leads: true, open: 1.8, tugs: 2, rest: 0.9, lean: 1.05, breath: 0.95, fly: 2.6,
    frog: true, slippery: true, wet: 1.4,
    scent: ['Bog.', 'Bog, but warmer.', 'Something lives in there. In Steve.'],
    cut: ['Careful, that bog is quite-', '...deep.'], over: ['Now you smell like me.', 'You are lying on my cousin.', 'Stay. It gets warm after a while. Do not ask why.'], exit: ['It comes with me anyway.'],
    says: { hit: ['Mind the frog.', 'That was mostly mud.', 'Something moved. Was that you or me?'], slips: ['*blop*', 'You will want a run-up.'] },
  },
  5: { // Crispy is a candle, and he comes twice
    rung: 3, tines: 4, least: 3, warn: 1.1, paws: 3, speed: 10.8, window: 0.65, leads: true, open: 1.6, tugs: 2, rest: 0.8, lean: 1, breath: 0.85, fly: 1.7,
    runs: 2, again: 0.55, smokes: true,
    scent: ['Smoke.', 'More smoke.', 'Eyebrows. Formerly.'],
    cut: ['Is it warm, or is that-', '...me.'], over: ['You are done. Well done.', 'Do not get up. You are nicely golden.'], exit: ['I will be back. I am always back. Ask the trees.'],
    says: { again: ['And ANOTHER thing.', 'I was not done.', 'And one for the road.'], hit: ['Fine. I grow back.', 'Most of me is numb. Go on.'] },
  },
  3: { // The Widower does not mind. He comes three times and then he looks at the horizon
    rung: 4, tines: 4, least: 3, warn: 0.9, paws: 2, speed: 11.3, window: 0.55, leads: true, open: 2.2, tugs: 0, rest: 0.4, lean: 1.2, breath: 0.85, fly: 2.2,
    runs: 3, again: 0.6, mute: true, dreams: true, stays: true,
    scent: ['Cold spruce.', 'Nothing recent.', 'He has been standing there since before you arrived.'],
    cut: ['', 'That was nice.'], over: ['That one looks like her.'], exit: ['Look after the moss.'],
    says: { hit: ['Good.'] },
  },
  4: { // Old Ironrack takes a while. And he bluffs
    rung: 6, tines: 6, least: 4, warn: 0.9, paws: 2, speed: 12.4, window: 0.45, leads: true, open: 1, tugs: 1, rest: 0.7, lean: 1.6, breath: 0.8, fly: 1.95,
    bluff: 0.45, slow: 0.8, fells: true,
    scent: ['Granite.', 'Older granite.', 'Your grandfather. Faintly.'],
    cut: ['I always land on my-', '...feet.'], over: ['Where did he go?', 'Speak up. I can only see the big parts.'], exit: ['It is cold up here. You will see.'],
    says: { bluff: ['Heh.', 'You should see your face.', 'Your grandfather fell for that too.'], hit: ['Hm. That one I felt.', 'Your grandfather hit harder. But less.'], small: ['Come back when I have heard of you.'] },
  },
};
