# Tools for Gladius

The game is one file, `gladius/index.html`: open it in a browser. Nothing in this folder is needed to play it.
Every tool says at its top what it does and which options it takes. They need Node and Playwright with Chromium.

## After a change

| command | what it tells you |
| --- | --- |
| `node syntax.js` | does the script parse |
| `node smoke.js` | every mode played to its results, no page error |
| `node e2e.js --list`, `node e2e.js part,part` | the game through real fingers, keys, mouse and gamepad, at many screen sizes |
| `node hud-check.js` | nothing overlaps or runs off the screen during a fight |
| `node save-check.js`, `node prog-check.js` | the career survives; rewards neither get lost nor repeat |
| `node run-check.js`, `node ball-check.js` | the rules of the Gauntlet and of Harpastum |
| `node last-blow.js <page> <w> <h> <touch: 0 or 1>` | the lens of a last blow, at nineteen places along the wall: both men in the picture, the winner never in front of the loser |
| `node trick-duel.js` | what the trick of each of the twelve rivals costs somebody who does nothing about it, and what it is worth to answer it, in duels out of a hundred |
| `node style-duel.js`, `node tactics.js`, `node run-play.js`, `node school-play.js` | balance: the weapons, one-trick players, whole Gauntlet runs, team matches with companions |
| `node hands.js` | balance of a whole duel: six scripted hands (one that uses everything, one that hammers, one that parries, …) fight through the real controls at any rank; rounds won, how long a duel lasts, how it ends, who is helped by the wreath, how much blows wear out, how long a first cut can be seen |
| `node loot-curve.js` | how many chests, pieces and sesterces an evening brings, match after match and run after run |
| `node beast-check.js` | the lion: paws that slide, acts that break a bone, what every omen can do to him, and whole bouts against him: how long, what they cost, whether they were fair |
| `node gpu-strict.js` | shaders that a phone would answer with black blocks or stray white dots |
| `node hitch-check.js`, `node cost.js`, `node gpu-mem.js`, `node leak-check.js` | stutter, cost of a frame, graphics memory, leaks |
| `node sound-check.js` | how loud every sound is, and whether it clicks or clips |

The lion's bout of the Gauntlet is a mode of its own for every tool that takes one: `venatio`, `venatio1` (the first meeting: he comes out of the dark) and `venatio2` (two of them). `node hitch-check.js run --upto 4` plays a run on to its first lion and names every shader that is built on the way.

`GLADIUS=<file>` in front of a command tests another copy of the page.

A feast runs by the calendar of the device. So that a test sees the same page on every day, the harness opens it without one; `open({ feast: 'saturnalia' })` puts one on,
`open({ feast: 'calendar' })` leaves it to the clock, and `GLADIUS_FEAST=saturnalia` in front of a command does it for any tool. In a browser `?feast=saturnalia` and `?feast=none` do the same.

## Looking at it

`snap.js` (one scripted picture), `strip.js` (a blow as a film strip), `reel.js` (what the player sees over a whole match), `rigshot.js` (gladiators side by side),
`beastshot.js` (the lion: any act or gait at any moment, from any side, as a film strip, next to gladiators), `codemap.js` (an index of the file: sections, functions, events).

## Pictures, models and poses

`assets/` holds the scripts that made everything embedded in the page; `assets/CREDITS.md` says what they were made of. `embed.js` puts a result into the page.
The arm poses come from `poses.js` through `posefit.js`; the pictures of the playlist from `keyart.js`.
