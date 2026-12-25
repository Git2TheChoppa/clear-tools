// Which baked pieces somebody is made of right now.
/** L: outfit.js description. on: {lod, hat, gun, slung, item, inj, crutch}. -> list of piece names for mesh.js */
export function pieces(L, { lod, hat, gun, slung, item, inj, crutch }) {
  const out = ['head', 'eyes', 'teeth', 'hands'], add = (...n) => out.push(...n), hood = L.hat === 'hood';
  if (L.top === 'tee') add('tee', 'bareArms'); else if (L.top === 'uniform') add('uniform', 'collar'); else { add(L.vest ? 'jacketv' : 'jacket', 'collar'); if (L.vest) add('vest'); } if (L.top === 'tee' && L.vest) add('vest');
  if (L.bottom === 'shorts') add('shorts', 'bareLegs'); else { add('pants'); if (L.top !== 'jacket') add('pants.coat'); } if (L.bottom === 'shorts' && L.top !== 'jacket') add('shorts.coat'); const feet = L.socks ? 'socks' : 'boots'; add(feet); if (!inj.fullcast) add(feet + '.left');
  // hair: the part a hat would cover only shows without one
  if (hood) add(L.hair === 'crop' || L.hair === 'balding' ? L.hair : 'pony', 'hood'); else { add(L.hair); if (!hat) add(L.hair + '.top'); if (L.hair === 'pony') add('pony.tail'); } if (L.beard === 'full') add('beard'); if (L.beard === 'moustache') add('moustache');
  if (hat && !hood && L.hat !== 'none') add('hat_' + (L.hat === 'backcap' ? 'cap' : L.hat)); if (L.glasses && lod < 2) add('glasses'); if (L.shades) add('shades'); if (L.pack) add('pack', 'packroll', 'straps'); if (L.ghillie) { add('rags'); if (hood) add('hoodrags'); }
  if (inj.bandage) add('bandage'); if (inj.neckbrace) add('neckbrace'); if (inj.armcast) add('armcast', 'sling'); if (inj.fullcast) add('armcast', 'strut', 'legcast'); if (inj.halo) add('halo', 'halovest'); if (crutch) add('crutch');
  if (gun) add('gun_' + gun, slung ? 'gunstrap' : 'sling_loose'); if (item) add(item); return out;
}
