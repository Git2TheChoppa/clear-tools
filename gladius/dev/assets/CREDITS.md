# Baked assets: where they come from

Every image and mesh embedded in `gladius/index.html` was made for this game with the scripts in this folder. The scripts are the source; the
embedded files are their output (`node gladius/dev/embed.js --list` shows what is in the page).

## Arena (`arena/`)

| asset | script | made of |
| --- | --- | --- |
| `crowd`, `crowda` | `people.py` (with `figure.py`) | 16 spectators in 8 poses, posed, draped and rendered in Blender (Cycles). Body, hair and garment base meshes: see below. |
| `statue` | `statue.py` (with `figure.py`, `people.py`) | five sculpted figures (victor, orator, Victoria, the emperor and his arm), fused, decimated, with baked occlusion. Same base meshes. |
| `sand`, `stone` | `ground.py`, `stone.py` | fully procedural height and colour tiles (numpy, scipy). |
| `trim` | `stone.py` | procedurally carved bands and a marble tile. |
| `signs` | `signs.py` | painted wall panels, drawn by the script; lettering rasterised from Liberation Serif (SIL Open Font License 1.1). |
| `emblem` | `emblem.py` | the mosaic sun, laid stone by stone by the script. |

### Base meshes (all CC0 1.0, public domain dedication)

- MakeHuman core assets (base mesh, targets, skeleton, weights): the MakeHuman project, CC0.
- Community garments and hair, CC0, by Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski, aethelraed, mindfront and wdg.

The body data is not part of this repository; the scripts read it from the folder named in `MHDATA`.

## Gladiators, helmets, weapons (`gladiator/`, `kit/`)

* **Human body, faces, eyes, hands** (shape and one skin photo as a base for the painted skin): MakeHuman system assets and community packs, all released under
  **CC0 1.0** by their authors: Data Collection AB, Joel Palmius, Jonas Hauquier, Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski, aethelraed, mindfront, wdg.
  Taken from an npm package that redistributes them; the data itself is not part of this repository (point `MHDATA` at it to rebuild). Motion capture data in that
  package is not used.
* **Armour, cloth, hair, helmets, weapons, shields, arena props**: modelled by the Python scripts in this folder, original designs.
* **The lion** (`lion`, `li_a`, `li_n`, `li_m`): sculpted, coloured, rigged and packed by `beast/` from nothing but numbers (numpy, scikit-image for marching cubes, xatlas).
  No outside model, scan or photo; the gaits and acts are written in the page itself.
* **Festival pieces** (`kitf`, `kf_a`, `kf_n`, `kf_m`: felt cap, crown of holly, sword of ice): modelled and baked by `kit/feast.py` with `kit/build.py <out> all only=h_pileus,h_holly,s_icicle px=512`.
  Their pictures for the menus (`picsf`) come from `tablets/`. Original designs, no outside material.
* **Harpastum ball** (`ballC`, `ballN`, `ballM`: colour, normals, enamel/roughness/metal): drawn from scratch by `ball/bake.py` (numpy, Pillow). No outside material.
* **Picture of the Saturnalia twist** (`ka_saturnalia`): a scene of the game itself, rendered by `../keyart.js`. No outside material. Everything else of the feast
  (candles, ribbon, evergreen, table, snowball) is drawn by the page from code.
* **Golden palm of the Games** (`cupalm`: a picture with a clear ground): modelled and rendered by `palm/palm.py`. Its card picture `ka_cup` is taken from the game itself (`../keyart.js`, scene `cup`).
* **Tools** used at build time only: Blender (`bpy`, GPL; the output is not covered by the licence of the tool), numpy, scipy, scikit-image, trimesh, xatlas,
  Pillow, meshoptimizer (MIT). None of them is shipped with the game.
* **three.js** r158 (MIT) is loaded from jsDelivr by the page.
