// Control hints by moment and input device. ui/ shows them, flow.js and other game code ask for them by key through G.ui.hint(key). First version; the content owner tunes wording.
export const HINTS = {
  look: { mouse: 'Move the mouse to look', touch: 'Drag on the right to look', pad: 'Right stick to look' },
  move: { mouse: 'W A S D to walk', touch: 'Drag on the left to walk', pad: 'Left stick to walk' },
  charge: { mouse: 'Hold the mouse button to lower your head. Let go to charge', touch: 'Hold Charge. Let go when you are lined up', pad: 'Hold RT. Let go to charge' },
  toss: { mouse: 'Click again right as you hit', touch: 'Tap Charge again right as you hit', pad: 'Tap RT again right as you hit' },
  sniff: { mouse: 'Hold the right mouse button or R to smell', touch: 'Hold Sniff to smell', pad: 'Hold LT to smell' },
  sneak: { mouse: 'Hold C to sneak', touch: 'Tap Sneak', pad: 'Hold B to sneak' },
  kick: { mouse: 'F kicks whatever is behind you', touch: 'Kick hits whatever is behind you', pad: 'LB kicks backwards' },
  sprint: { mouse: 'Shift to gallop', touch: 'Push the stick all the way to gallop', pad: 'Click the left stick to gallop' },
  bellow: { mouse: 'Q to bellow', touch: 'Tap Bellow', pad: 'Y to bellow' },
  eat: { mouse: 'Hold E to eat', touch: 'Hold the prompt to eat', pad: 'Hold X to eat' },
  tree: { mouse: 'Stop moving in cover. You are a tree', touch: 'Stop moving in cover. You are a tree', pad: 'Stop moving in cover. You are a tree' },
  lock: { mouse: 'W to push, A and D to stay upright, click when he slips', touch: 'Push up, keep level, tap Shove when he slips', pad: 'Push up, keep level, RT when he slips' },
  dance: { mouse: 'A and D on the beat', touch: 'Tap left and right on the beat', pad: 'Left stick on the beat' },
  home: { mouse: 'It is getting dark. Find a quiet spot and bed down', touch: 'It is getting dark. Find a quiet spot and bed down', pad: 'It is getting dark. Find a quiet spot and bed down' },
};
