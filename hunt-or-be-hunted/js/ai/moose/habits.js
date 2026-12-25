// What makes each resident bull himself. Keyed by territory number (RIVALS in content/names.js).
//   fight:  paw/speed/turn multiply the usual timing; flinch, vain, mute, feint, twice, bog, leans switch on behaviour in rival.js
//   lock:   read by wrestle.js (soft, double, feint, lean, twist, yields)
//   tape:   the last line on the tale of the tape: [label, you, him]
export const HABITS = {
  1: { // Kevin
    flinch: true, paw: 1.1, speed: 0.95, lock: { soft: 0.75 }, tape: ['Wins', 'Some', 'None. A ribbon'],
    scent: ['Milk.', 'Cologne. Not his.', 'He has practised this in a puddle.'],
    says: { flinch: ['Not the horns. NOT THE HORNS.', 'I was not ready. That one was practice.', 'Is it over?'], surge: ['Sorry!', 'Sorry. Sorry.'], excuse: ['Okay. Okay! It is your meadow.', 'I left a pond running. I have to go.', 'Can you tell people it was close?'] },
  },
  2: { // Lars
    vain: true, lock: { yields: 0.88, twist: 1.1 }, tape: ['Skin care', 'Mud', 'Four kinds of mud'],
    scent: ['Birch sap. In the hair.', 'Mud, applied in layers.', 'He has been looking into that puddle since dawn.'],
    says: { preen: ['Hold on. Hold on. Okay.', 'Look at the light on these.', 'Are they still even? Be honest.'], face: ['NOT the face.', 'I said NOT the FACE.'], excuse: ['Keep the trees. I need to go and look at a lake.', 'You got my bad side. Both of them.'] },
  },
  3: { // The Widower
    mute: true, relentless: true, paw: 0.85, tape: ['Hobbies', 'This', 'None'],
    scent: ['Cold spruce.', 'Nothing recent.', 'He has been standing there since before you arrived.'],
    says: { excuse: ['That was nice.'] },
  },
  4: { // Old Ironrack
    feint: 0.5, turn: 0.85, lock: { feint: 0.38 }, tape: ['Born', 'Recently', 'Before the mountain'],
    scent: ['Granite.', 'Older granite.', 'Your grandfather. Faintly.'],
    says: { feint: ['Heh.', 'You should see your face.', 'Your grandfather fell for that too.'], excuse: ['I was going to retire here. I will retire over there.', 'Tell them it took you a week.'] },
  },
  5: { // Crispy
    twice: true, speed: 1.05, lock: { double: true, soft: 0.5 }, tape: ['On fire', 'Never', 'Twice'],
    scent: ['Smoke.', 'More smoke.', 'Eyebrows. Formerly.'],
    says: { twice: ['And ANOTHER thing.', 'I was not done.', 'And one for the road.'], excuse: ['Fine. It was due to burn down again anyway.', 'I will be back. I am always back. Ask the trees.'] },
  },
  6: { // Swamp Donkey Steve
    bog: true, turn: 0.9, tape: ['Contents', 'Moose', 'Bog, mostly'],
    scent: ['Bog.', 'Bog, but warmer.', 'Something lives in there. In Steve.'],
    says: { bog: ['Get in. It is warm. Do not ask why it is warm.', 'You coming in or what?', 'Mind the frogs. They work for me.'], excuse: ['Keep the swamp. It comes with me anyway.', 'Take care of the smell. She needs you.'] },
  },
  7: { // Doug
    leans: true, turn: 0.75, lock: { lean: true, twist: 1.2 }, tape: ['Breakfast', 'Willow', 'Fourteen buns'],
    scent: ['Hot dog buns.', 'The bag they came in.', 'Mustard. He is at peace.'],
    says: { lean: ['I am just going to lean.', 'Do not mind me.', 'This is nice.'], excuse: ['I was going to sit down anyway.', 'You win. Is there food at yours?'] },
  },
};
