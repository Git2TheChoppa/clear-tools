// Where a body can come down. The id is what a prop calls itself (its `landing`, see js/world/props), or one of ground, water, tree and roof.
// [the general kind that stories and remarks know, where the paper says it happened, the thing itself]
export const LANDINGS = {
  portaPotty: ['potty', 'in a porta-potty', 'the porta-potty'], outhouse: ['potty', 'in an outhouse', 'the outhouse'],
  tent: ['tent', 'in somebody else\'s tent', 'the tent'], wallTent: ['tent', 'in a hunting camp', 'the tent'], glampingTent: ['tent', 'in a 200-dollar tent', 'the tent'],
  truck: ['vehicle', 'on a truck', 'the truck'], camperVan: ['vehicle', 'on a camper van', 'the van'], camperTrailer: ['vehicle', 'on a trailer', 'the trailer'],
  canoe: ['thing', 'in a canoe', 'the canoe'], rowingBoat: ['thing', 'in a rowboat', 'the boat'], dock: ['thing', 'on the dock', 'the dock'],
  campfire: ['thing', 'in a campfire', 'the campfire'], barbecue: ['thing', 'on a barbecue', 'the barbecue'], campKitchen: ['thing', 'in somebody\'s lunch', 'the camp kitchen'],
  lawnChair: ['thing', 'in a lawn chair', 'the lawn chair'], picnicTable: ['thing', 'in a potato salad', 'the picnic table'], hammock: ['thing', 'in a hammock', 'the hammock'],
  clothesLine: ['thing', 'in the laundry', 'the clothes line'], volleyballNet: ['thing', 'in a volleyball net', 'the net'], archeryTarget: ['thing', 'in an archery target', 'the target'],
  scarecrow: ['thing', 'on a scarecrow', 'the scarecrow'], hayBale: ['thing', 'in a hay bale', 'the hay bale'], plywoodCow: ['thing', 'on a plywood cow', 'the plywood cow'], gnome: ['thing', 'on a garden gnome', 'the gnome'],
  woodpile: ['thing', 'on a woodpile', 'the woodpile'], lumberStack: ['thing', 'on a stack of lumber', 'the lumber'], logDeck: ['thing', 'on a pile of logs', 'the logs'], sawdustBurner: ['thing', 'on the old sawmill burner', 'the burner'],
  guardRail: ['thing', 'on a guard rail', 'the guard rail'], infoBoard: ['thing', 'on the information board', 'the information board'], campgroundSign: ['thing', 'on the campground sign', 'the campground sign'],
  camoBlind: ['thing', 'on a hunting blind', 'the hunting blind'], fireLookout: ['thing', 'on the fire lookout', 'the lookout'], awning: ['thing', 'on an awning', 'the awning'],
};
const PLAIN = new Set(['ground', 'water', 'tree', 'roof', 'vehicle', 'potty', 'tent']), words = (id) => String(id).replace(/([A-Z])/g, ' $1').toLowerCase();
/** ground | water | tree | roof | vehicle | potty | tent | thing */
export const landingKind = (id) => LANDINGS[id]?.[0] ?? (PLAIN.has(id) ? id : 'thing');
export const landingAt = (id) => LANDINGS[id]?.[1] ?? (PLAIN.has(id) ? undefined : `on a ${words(id)}`), landingThe = (id) => LANDINGS[id]?.[2] ?? (PLAIN.has(id) ? undefined : `the ${words(id)}`);
