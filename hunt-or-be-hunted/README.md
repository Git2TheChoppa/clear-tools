# Hunt or be Hunted

A first-person game in which you are the moose. Get the hunters before they get you.

Charge people with your antlers and see how far they fly. Fight rival bulls for their land, talk a cow into tolerating you, raise calves, lose your things to a goose. When a hunter gets you, you end up on his living-room wall, and you play on as your calf, who saw everything. Hold every meadow in the valley and the town makes you mayor.

There is one daily hunt a day, the same for everybody, with something wrong with it: freak snowfall, a bowling league, nothing but Garys. The best launch can be saved as a trail-camera photo or a short video, or sent to a friend as a distance to beat.

Runs in any recent browser with WebGL 2: mouse and keyboard, touch, or gamepad.

## Play it locally

```
node tools/serve.mjs        # then open the printed address
```

There is no build step. `index.html` loads plain ES modules from `js/`, and three.js from `vendor/`.

## Controls

| | Mouse and keyboard | Gamepad |
|---|---|---|
| Walk, look | W A S D, mouse | sticks |
| Gallop | Shift | left stick click |
| Charge | hold the left button, let go | hold RT, let go |
| Antler toss | click again right as you hit | tap RT |
| Kick backwards | F | LB |
| Smell | hold the right button or R | hold LT |
| Sneak | C | B |
| Bellow | Q | Y |
| Jump | Space | A |
| Take a selfie (once you have a phone) | V | D-pad up |
| Eat, use | hold E | hold X |
| Map, pause | M, Esc | View, Menu |

On a phone or tablet the controls are on screen.

## Where things are

| Folder | What lives there |
|---|---|
| `js/main.js` | Boot, module loading, the frame loop |
| `js/core` | Shared context `G`, events, input, colliders, saving, quality tiers |
| `js/world` | Terrain, plants, sky and weather, props, small wildlife, physics |
| `js/actors` | Moose, people, the first-person antlers, loot |
| `js/ai` | Hunters, rival bulls and family, wolves and the bear, the goose |
| `js/game` | Player, combat, the day director, seasons, fights, courtship, the daily hunt, trail cam and its viewfinder, replays and videos, selfies, the wanted flyer, park signs, the election |
| `js/render` | Shader globals, fur, particles, headlamps, post-processing |
| `js/audio` | Every sound and tune, synthesised |
| `js/ui`, `css` | Title, HUD, touch controls, newspaper, menus |
| `js/content` | Words: people, barks, narrator, perks, loot, daily twists, headlines, trophies |
| `js/stubs` | Bare-bones stand-ins for each module. A module that fails to load is replaced by its stub, so the game always starts |
| `tools` | Dev server, headless tests, model sculpting |

Everything hangs off one object, `G` (`js/core/context.js`), and modules talk through `G.events`. The person who wants to add a joke only needs `js/content`.

## Testing

The tools need Node and Playwright.

```
node tools/sim.mjs --secs 700 --seed 3 --events     # a bot plays, no drawing, hundreds of times faster than real time
node tools/balance.mjs --runs 12 --days 1 --bot 0.6  # plays a dozen first days: survival, distances, quiet stretches
node tools/gallery.mjs out --q high                 # photographs every season and situation
node tools/shot.mjs a.png "scene=free&season=1&tod=17&pos=-122,-88&yaw=-2.4"
```

`node tools/strip.mjs strip.jpg --secs 120` turns the first two minutes of a bot's life into one sheet of pictures, which is the quickest way to judge the pace.

The source folder works as it is on any static host. For a copy that loads faster, `node tools/stage.mjs OUTDIR --esbuild DIR` bundles the game into about fifty files (install esbuild in any `DIR` first: `npm i --prefix DIR esbuild`). Add `--root OUTDIR` to any of the tools above to run it on that copy.

Useful address parameters: `?q=low|medium|high|ultra`, `?seed=7`, `?fresh` (ignore saved data), `?stub=name,name` (swap modules for their stand-ins), `?twist=league` (a daily hunt with that twist, see `js/content/twists.js`).

Models are sculpted offline from distance fields (`tools/sdf.mjs`, `tools/bake-*.mjs`, needs `npm install`) and packed into the modules under `js/actors`.
