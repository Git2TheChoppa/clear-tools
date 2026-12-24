// Conversations between people who do not know a moose is listening. First version; the content owner fills it.
// who: [hunter id or null for anyone, ...] in speaking order; lines: [speaker index, text]. Played line by line when two people stand near each other and nobody is alarmed.
export const BANTER = [
  { who: [null, null], lines: [[0, 'Is it true they can smell fear?'], [1, 'I think that is dogs.'], [0, 'What do they smell, then?'], [1, 'You, mostly.']] },
  { who: ['gary', null], lines: [[1, 'How is the arm?'], [0, 'Which one?']] },
  { who: [null, null], lines: [[0, 'What do we do if one charges?'], [1, 'Lie down and play dead.'], [0, 'That is bears.'], [1, 'Then I do not know, Phil.']] },
];
/** One-liners into a radio or phone. */
export const RADIO = ['I have visual on... a bush. It is a bush.', 'Tell her I am working late.', 'No, a MOOSE. M, O... yes.'];
/** Said after landing, while getting up or limping away. */
export const AFTERMATH = ['I would like to go home now.', 'I have seen the top of the trees.', 'Nobody tell my wife.', 'Is my hat okay?', 'That is a zero-star forest.'];
