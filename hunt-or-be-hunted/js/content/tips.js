// Control hints by moment and input device. ui/ shows them, flow.js and other game code ask for them by key through G.ui.hint(key).
const same = (t) => ({ mouse: t, touch: t, pad: t });
export const HINTS = {
  look: { mouse: 'Move the mouse to look', touch: 'Drag on the right to look', pad: 'Right stick to look' },
  move: { mouse: 'W A S D to walk', touch: 'Drag on the left to walk', pad: 'Left stick to walk' },
  charge: { mouse: 'Hold the mouse button to lower your head. Let go to charge', touch: 'Hold Charge. Let go when you are lined up', pad: 'Hold RT. Let go to charge' },
  toss: { mouse: 'Click again just as you hit', touch: 'Tap Charge again just as you hit', pad: 'Tap RT again just as you hit' },
  sniff: { mouse: 'Hold the right mouse button or R to smell', touch: 'Hold Sniff to smell', pad: 'Hold LT to smell' },
  sneak: { mouse: 'Hold C to sneak. He has no idea', touch: 'Tap Sneak. He has no idea', pad: 'Hold B to sneak. He has no idea' },
  kick: { mouse: 'Behind you. F kicks backwards', touch: 'Behind you. Kick goes backwards', pad: 'Behind you. LB kicks backwards' },
  sprint: { mouse: 'Shift to gallop', touch: 'Push the stick all the way to gallop', pad: 'Click the left stick to gallop' },
  bellow: { mouse: 'Q to bellow. Everybody will hear it', touch: 'Tap Bellow. Everybody will hear it', pad: 'Y to bellow. Everybody will hear it' },
  eat: { mouse: 'Hold E to eat. Leaves are medicine', touch: 'Hold the prompt to eat. Leaves are medicine', pad: 'Hold X to eat. Leaves are medicine' },
  tree: same('Stand still in cover. You are a tree'),
  lock: { mouse: 'W to push, A and D to stay upright, click when he slips', touch: 'Push up, keep level, tap Shove when he slips', pad: 'Push up, keep level, RT when he slips' },
  rival: { mouse: 'Charge or bellow (Q) to accept. Walk away to decline', touch: 'Charge or Bellow to accept. Walk away to decline', pad: 'Charge or bellow (Y) to accept. Walk away to decline' },
  dance: { mouse: 'A and D on the beat', touch: 'Tap left and right on the beat', pad: 'Left stick on the beat' },
  selfie: { mouse: 'V takes a picture of you. And whatever is behind you', touch: 'Tap the camera for a photo of you. And whatever is behind you', pad: 'D-pad up takes a picture of you. And whatever is behind you' },
  home: same('It is getting dark. Find a quiet spot and lie down'),
};
