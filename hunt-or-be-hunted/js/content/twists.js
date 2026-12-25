// The daily hunt: one autumn day with one thing wrong with it, the same for everybody. The rules live in game/daily.js.
//   name  title screen, paper and the text people send · line  what the narrator opens with
//   list  who comes: ids from content/hunters.js, a+b arrive together · cast  what the first, second, third of one id are called and wear
//   look  the season it looks like, 0 autumn to 3 summer · force  fixed weather (world/sky/weather.js) · fog  how thick, 1 = twenty-five metres · hours  [from, to, seconds]
//   crowd how many more than usual are let in at once · mods  works like a perk · size, rack, kg  you · armed: false  nobody has bullets
//   pins  the first group stands in a triangle · goals extra things to do · cows  real ones · goose  yours · easy  distances stay out of the record book
const USUAL = ['gary', 'rookie+rookie', 'tracker', 'rookie', 'terry', 'rookie+rookie', 'dale'];

/** The first round goes in this order, starting with number 1. After that every round is shuffled. */
export const TWISTS = [
  { id: 'gary', name: 'Nothing but Garys', line: 'There are eight men in the forest today. All of them are called Gary. The permit office has stopped asking.',
    list: ['gary', 'gary+gary', 'gary', 'gary+gary', 'gary', 'gary'], crowd: 1,
    cast: { gary: [
      { name: 'Gary', title: 'The original. Accept no other' },
      { name: 'Other Gary', title: 'Tired of being called that', outfit: { jacket: 0x39414f, pants: 0x33373d, beard: 'full', beardColor: 0x3a2a1e, glasses: false } },
      { name: 'Little Gary', title: 'Stood on a box for the permit photo', outfit: { jacket: 0x6d7a4a, beard: 'none', belly: 0.1 }, scale: 0.88, massK: 0.8 },
      { name: 'Gary From Work', title: 'Met Gary at work. Regrets it', outfit: { jacket: 0x8d97a3, pants: 0x2b2f36, beard: 'none', belly: 0.25 } },
      { name: 'Gary Senior', title: 'Gary\'s father. Also a Gary', outfit: { jacket: 0x7a2f22, plaid: true, beard: 'grey', belly: 0.7 }, scale: 0.97 },
      { name: 'Big Gary', title: 'Brought four sandwiches', outfit: { jacket: 0x4a4038, beard: 'full', beardColor: 0x8a5a2b, belly: 1, glasses: false }, scale: 1.14, massK: 1.5 },
      { name: 'Gary, No Relation', title: 'Says so before you ask', outfit: { jacket: 0x2f3b30, camo: true, beard: 'stubble', belly: 0.35 } },
      { name: 'Final Gary', title: 'There are no more Garys after this one', outfit: { jacket: 0x23262b, pants: 0x23262b, beard: 'stubble', shades: true, glasses: false, belly: 0.3 }, skill: 0.4, hp: 2, scale: 1.05, xp: 90 },
    ] } },
  { id: 'snow', name: 'Freak snowfall', line: 'It snowed in the night. In October. Everybody came in the wrong shoes.', look: 1, force: { snowfall: 0.4, windStrength: 0.25 }, list: USUAL },
  { id: 'small', name: 'Shrunk in the wash', line: 'This moose is four feet tall. Nobody has told him, and today is not the day.', size: 0.62, rack: 1.4, mods: { mul: { launch: 1.2, stealth: 0.7, steer: 1.3 } }, list: USUAL },
  { id: 'light', name: 'Nobody had breakfast', line: 'The diner in town was closed this morning. Every hunter out here is a little lighter than usual. You will notice.', mods: { mul: { launch: 1.5 } }, easy: true, list: USUAL },
  { id: 'goose', name: 'The goose is with you', line: 'The goose has listened to both sides, and it has picked yours. Nobody knows what you did for it.', goose: true, list: ['gary', 'rookie+rookie', 'caller', 'rookie', 'chad', 'rookie+rookie', 'dale'] },
  { id: 'pairs', name: 'Bring a friend day', line: 'Permits are two for one today. Everybody has brought a friend, and is standing very close to him.', crowd: 3, mods: { mul: { comboTime: 1.6 } }, list: ['rookie+rookie', 'gary+rookie', 'rookie+rookie', 'dale+rookie', 'rookie+rookie', 'poacher+poacher'] },
  { id: 'coffee', name: 'Coffee in the creek', line: 'Somebody dropped a thermos in the creek. The moose had some. The moose had all of it.', mods: { mul: { speed: 1.3, windup: 1.7, chargeSpeed: 1.15, chargeTime: 1.35, stamina: 1.5, regen: 1.8 } }, easy: true, list: ['gary', 'rookie+rookie', 'tracker', 'rookie+rookie', 'chad', 'terry', 'rookie+rookie', 'dale'] },
  { id: 'night', name: 'Night shift', line: 'They have come at night, because a moose cannot see in the dark. A moose can see in the dark. It is the hunters who cannot.', hours: [20.3, 29.2, 330], list: ['rookie+rookie', 'gary', 'tracker', 'rookie+rookie', 'poacher', 'dale'] },
  { id: 'fans', name: 'Content house', line: 'Seven people with cameras have rented the campground. None of them has looked up from the screen yet.', crowd: 2, list: ['chad', 'chad+chad', 'chad', 'chad+chad', 'chad'],
    cast: { chad: [
      { name: 'Chad Buckmaster', title: '2.1 million followers. No friends' },
      { name: 'Tanner Unscripted', title: 'Has a script', outfit: { jacket: 0x4c5a3a, vest: 0x00b7d8, hat: 'beanie', hatColor: 0xd8a02a, beard: 'full', beardColor: 0x6b3f22 } },
      { name: 'Jaxx Timberline', title: 'Real name Kevin', outfit: { jacket: 0x7a2f22, plaid: true, vest: null, hat: 'none', beard: 'full', shades: false } },
      { name: 'Skylar Unplugged', she: true, title: 'Posts hourly', outfit: { jacket: 0xb9a37c, vest: null, hat: 'sun', hatColor: 0xe8dfc2, beard: 'none', hair: 0xc9974f } },
      { name: 'Brody Barefoot', title: 'Regretting the brand', outfit: { jacket: 0x55613c, vest: null, hat: 'boonie', hatColor: 0x3f4a30, beard: 'stubble', shades: false } },
      { name: 'Dakota Dawnlight', she: true, title: 'Has never been up before noon', outfit: { jacket: 0x8a4f6d, vest: null, hat: 'beanie', hatColor: 0xe9e2d2, beard: 'none', hair: 0x2b1d16 } },
      { name: 'Kevin Who Does the Drone', title: 'Eleven followers. Better person', outfit: { jacket: 0x59606b, vest: null, hat: 'backcap', hatColor: 0x7d2f2a, beard: 'none', glasses: true, shades: false, belly: 0.3 } },
    ] } },
  { id: 'empty', name: 'The shop was closed', line: 'The shop was closed this morning, so nobody has any bullets. They came anyway. They had already told people.', armed: false, crowd: 6, hours: [9.5, 17.5, 260], goals: ['bowl'], list: ['rookie+rookie', 'gary', 'rookie+rookie+rookie', 'tracker', 'rookie+rookie', 'poacher', 'rookie+rookie+rookie', 'dale'] },
  { id: 'league', name: 'Bowling league', line: 'The Loon Lake Bowling League is on a nature walk. They walk the way they are used to. In a triangle.', crowd: 9, pins: true, goals: ['bowl'], mods: { mul: { bowl: 1.9 } }, list: [Array(10).fill('rookie').join('+'), 'gary', 'dale'],
    cast: { rookie: ['Dolores', 'Lefty', 'Gutter Bill', 'Spare Tony', 'Captain Ruth', 'Split Marvin', 'Thumbs', 'Quiet Ed', 'Pinky', 'The New Guy'].map((name, i) => ({ name, title: i === 9 ? 'Joined on Tuesday' : 'Loon Lake Bowling League', she: i === 0 || i === 4, weapon: i % 5 ? 'none' : 'rifle', outfit: { jacket: 0x1f5f8b, pants: 0xd8d2c0, vest: null, hat: i % 3 ? 'none' : 'cap', hatColor: 0xf2ead6, belly: [0.2, 0.5, 0.9, 0.4, 0.2, 0.6, 0.3, 0.1, 0.4, 0][i], beard: i === 0 || i === 4 ? 'none' : ['none', 'grey', 'stubble'][i % 3] } })) } },
  { id: 'fog', name: 'Fog', line: 'You cannot see them. They cannot see you. They are coping with this by talking the whole time.', fog: 1, force: { mist: 1, windStrength: 0.04, rain: 0 }, mods: { mul: { stealth: 0.45, sniff: 1.5 } }, list: ['gary', 'rookie+rookie', 'caller', 'rookie+rookie', 'tracker', 'rookie', 'dale'] },
  { id: 'big', name: 'Eleven hundred pounds of oats', line: 'Somebody left the feed shed open last night. There were eleven hundred pounds of oats in it. There are none in it now.', size: 1.3, rack: 1.55, kg: 720, mods: { mul: { launch: 1.3, armor: 0.8 }, add: { hp: 40 } }, easy: true, list: ['gary', 'rookie+rookie', 'dale', 'rookie+rookie', 'tracker', 'chad', 'dale'] },
  { id: 'suits', name: 'Costume party', line: 'Some of the moose in the valley today are two men in a suit. The others are moose. Good luck to everybody.', cows: 3, crowd: 1, goals: ['cow'], list: ['kyles', 'rookie', 'kyles', 'caller', 'rookie+rookie', 'kyles'],
    cast: { kyles: [{ name: 'The Kyles', title: 'Two men, one moose suit' }, { name: 'The Other Kyles', title: 'Same shop, cheaper suit' }, { name: 'The Kevins', title: 'They thought it was a wedding' }] } },
  { id: 'heat', name: 'Heat wave', line: 'It is 31 degrees in October. The hunters have stayed home. The campers have not.', look: 3, crowd: 5, goals: ['smash'], list: ['camper+camper', 'camper+camper+camper', 'chad', 'camper+camper', 'gary', 'ranger'] },
  { id: 'rain', name: 'Sideways rain', line: 'It is raining sideways. They cannot hear you. They cannot hear each other either, and it has not stopped them.', force: { rain: 1, windStrength: 1 }, mods: { mul: { stealth: 0.55 } }, list: ['rookie', 'gary', 'rookie+rookie', 'terry', 'tracker', 'rookie+rookie', 'dale'] },
  { id: 'debs', name: 'Deb has sisters', line: 'Deb has three sisters. They all shoot like Deb. This would be a good day to be a tree.', crowd: 1, goals: ['sneak'], list: ['rookie', 'deb', 'gary', 'deb', 'rookie+rookie', 'deb', 'deb'],
    cast: { deb: [{ name: 'Lorna', title: 'The nice one', outfit: { hair: 0xc9c2b4 } }, { name: 'Peg', title: 'Taught Lorna', outfit: { hair: 0x6b4a30 } }, { name: 'Barb', title: 'Taught Peg', outfit: { hair: 0xb5562b } }, { name: 'Deb', title: 'Taught everybody' }] } },
];
