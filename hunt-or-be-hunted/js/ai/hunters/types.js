// What makes each kind of person different. Anything left out falls back to a weekend warrior with a new hat.
//   social walks and talks with others · nerve 0..1+ how many flying friends they can take · react weights for charge.js · range [too close, too far] in metres
//   eyes m · wits/ears/forget see perception.js · aim fixed accuracy · bite how hard he hits, see shooting.js · turn rad/s · calm/alarm replace the default scripts
import { stroll } from './calm.js';
import { alarm } from './hunt.js';
import { type as gary } from './types/gary.js';
import { type as stand } from './types/stand.js';
import { type as influencer } from './types/influencer.js';
import { type as caller } from './types/caller.js';
import { type as costume } from './types/costume.js';
import { type as heavy } from './types/heavy.js';
import { type as tracker } from './types/tracker.js';
import { type as sniper } from './types/sniper.js';
import { type as ranger } from './types/ranger.js';
import { type as camper } from './types/camper.js';
import { type as poacher } from './types/poacher.js';

const base = { nerve: 0.55, calm: stroll, alarm };
const TYPES = { stroller: { social: true, aim: 0.85 }, gary, stand, influencer, caller, costume, heavy, tracker, sniper, ranger, camper, poacher };
/** By character first, then by def.type. */
export const typeOf = (def) => ({ ...base, ...(TYPES[def.id] || TYPES[def.type] || TYPES.stroller) });
