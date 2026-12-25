// The writing on a saved video. It has to work without sound, on a phone, for somebody who has never seen the game.
// {n} is the name of whoever is about to leave.

export const SETUP = 'POV: you\u2019re a moose';

/** Second line, by who it is. The first one that has not been used this session goes on. */
export const ABOUT = {
  gary: ['Gary said it would be a quiet weekend', 'Gary is holding the map upside down', 'Gary knows you by now', 'Gary has a job interview on Monday'],
  terry: ['Terry feels safe up there', 'Terry trusts this ladder', 'Terry has been up there since four'],
  chad: ['Chad is live', 'Chad asked for more content', 'Chad wants to go viral'],
  caller: ['Walt thinks this is going well', 'Walt called. You came', 'Walt said all the right things'],
  dale: ['Dale brought a cooler', 'Dale has called dibs on you', 'Dale says it takes a lot to move him'],
  kyles: ['The Kyles are in disguise', 'That is not a cow', 'There are two Kyles in there'],
  deb: ['Deb never misses', 'Deb has done the math', 'Nobody launches Deb'],
  ranger: ['Officer Pam has a form for this', 'Officer Pam is asking you to calm down', 'There is a fine for this'],
  rookie: ['{n} started today', '{n} watched a video about this', '{n} was told to stay by the truck'],
  tracker: ['Uncle Rick found your hoofprint', 'Uncle Rick can read the forest', 'Uncle Rick has found you. Well done'],
  camper: ['{n} is here for the marshmallows', '{n} gave this campsite four stars', '{n} came here to unplug'],
  poacher: ['Slippery Pete has no licence', 'Slippery Pete should not be here', 'Slippery Pete was never here'],
};
/** For everybody else, and for variety. Whether they had seen you coming or not. */
export const UNAWARE = ['{n} has no idea', '{n} did not hear a twig', '{n} came here to relax', '{n} is thinking about lunch'];
export const AWARE = ['{n} knows', '{n} is reconsidering', '{n} has made eye contact', '{n} would like to talk about this'];

/** On the last card, under the score. */
export const SIGNOFF = ['Your turn', 'Beat that', 'Go on, then'];

/** While the film is being made, and what the page says when it is ready. */
export const ROLLING = 'Rolling. Try to look natural';
export const DEAF = 'This browser cannot record. Film the screen, like the rest of us';
