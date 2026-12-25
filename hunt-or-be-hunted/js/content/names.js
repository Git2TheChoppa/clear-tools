// Moose are named after the pun they deserve. Heirs get a numeral.
import { RIVAL_LINES } from './moose.js';
export const BULL_NAMES = ['Bartholomoose', 'Enormoose', 'Anonymoose', 'Infamoose', 'Magnanimoose', 'Vamoose', 'Ginormoose', 'Venomoose', 'Unanimoose', 'Autonomoose', 'Famoose', 'Hippopotamoose', 'Blasphemoose', 'Marshmoose', 'Moosetache', 'Mooseidon', 'Synonymoose', 'Isthmoose', 'Hummoose', 'Moosterpiece', 'Moostermind', 'Zeusmoose', 'Octopoose', 'Moosician', 'Gluteus Maximoose', 'Ignoramoose', 'Thermoose', 'Moosquito', 'Papa Moosé', 'Moosekateer', 'Chocolate Moose', 'Baba Ganmoose', 'Pusillanimoose', 'Cantankermoose', 'Prepostermoose', 'Disastermoose', 'Mischievmoose', 'Ominmoose', 'Hypothermoose', 'Moosaic', 'Mooseum', 'Moosli'];
/** Each name has a personality: cowType(name) in moose.js. */
export const COW_NAMES = ['Moosha', 'Antlerina', 'Moossandra', 'Winifred', 'Moosephine', 'Bogdana', 'Lily Pad', 'Patricia', 'Mooselle', 'Willow', 'Agnes', 'Birchwood', 'Moosanna', 'Fern', 'Beverly', 'Moosadora', 'Gladys', 'Juniper', 'Moosa Lisa', 'Olga', 'Marguerite', 'Moonmoose', 'Tamarack', 'Brenda', 'Edith', 'Hazel', 'Clover'];
export const CALF_NAMES = ['Moosling', 'Biscuit', 'Moosely', 'Wobbles', 'Twig', 'Junior', 'Noodle', 'Acorn', 'Mini Moose', 'Pebble', 'Mooselet', 'Pudding', 'Stilts', 'Button', 'Moosenugget', 'Sprout', 'Bramble', 'Dumpling', 'Knees', 'Tater', 'Crumb', 'Pickle', 'Turnip', 'Gravy', 'Waffles', 'Moose Two', 'Beans', 'Small Gary'];
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
/** The resident bulls, by territory number. taunt = what they say while you stare at each other. lines = the rest of the conversation. */
export const RIVALS = [
  null,
  { t: 1, name: 'Kevin', title: 'Fourteen months old and already divorced', level: 1, mass: 300, size: 0.6, points: 6, taunt: ['Please go away.', 'My dad is bigger than you.', 'I am nearly two.', 'I know karate. It is a kind of bush.'] },
  { t: 2, name: 'Lars', title: 'Pretty. Knows it', level: 2, mass: 390, size: 0.95, points: 12, taunt: ['Not the face.', 'Do you even groom?', 'You are standing in my reflection.', 'I feel sorry for your barber. It is a tree.'] },
  { t: 3, name: 'The Widower', title: 'Nobody asks', level: 4, mass: 500, size: 1.15, points: 16, taunt: ['...', 'I have buried better.', 'You should have brought flowers.'] },
  { t: 4, name: 'Old Ironrack', title: 'King of the mountain since before the mountain', level: 6, mass: 640, size: 1.5, points: 24, taunt: ['I remember your grandfather. He flew well.', 'Kneel, calf.', 'I have outlived better ideas than you.', 'Speak up. I am nineteen.'] },
  { t: 5, name: 'Crispy', title: 'Survived the fire. Started the fire?', level: 3, mass: 430, size: 1.0, points: 11, taunt: ['Everything burns.', 'Smell that? That is me.', 'Do you have a light?', 'These eyebrows were a choice. Not my choice.'] },
  { t: 6, name: 'Swamp Donkey Steve', title: 'Ninety percent bog by volume', level: 3, mass: 470, size: 0.9, points: 9, taunt: ['This is a private bog.', '*wet noises*', 'You are standing on my cousin.', 'Come in. Wipe nothing.'] },
  { t: 7, name: 'Doug', title: 'Lives on hot dog buns', level: 2, mass: 560, size: 0.8, points: 8, taunt: ['You gonna finish that?', 'I will sit on you.', 'Do you have any bread on you?', 'I have not run since June.'] },
].map((r) => r && { ...r, lines: RIVAL_LINES[r.t] });
