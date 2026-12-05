// Older Wiewióra generations from Geni, linked above Franciszek (1836–1914).
(async (DRY) => {
  const tree = await fetch('/api/tree', { cache: 'no-store' }).then(r => r.json());
  const ppl = Array.isArray(tree.people) ? tree.people : Object.values(tree.people);
  const byId = Object.fromEntries(ppl.map(p => [p.id, structuredClone(p)]));
  if (!byId.franciszek_dziad) throw new Error('brak franciszek_dziad');
  if ((byId.franciszek_dziad.parents || []).length) throw new Error('franciszek_dziad ma już rodziców');

  let czernidla = byId.malgorzata_molak?.birthPlace || { name: 'Czernidła' };
  let cieciszew = { name: 'Cieciszew' };
  try {
    const rows = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&accept-language=pl&countrycodes=pl&q=' + encodeURIComponent('Cieciszew, Konstancin-Jeziorna')).then(r => r.json());
    if (rows[0]) cieciszew = { name: 'Cieciszew', lat: Math.round(+rows[0].lat * 1e4) / 1e4, lon: Math.round(+rows[0].lon * 1e4) / 1e4 };
  } catch {}
  const SRC = 'Źródło: Geni World Family Tree (przez MyHeritage).';
  const R = id => ({ id, type: 'blood' });
  const M = id => ({ id, type: 'married' });
  const out = {};
  const put = o => { out[o.id] = { branch: 'franciszek', parents: [], children: [], spouses: [], siblings: [], lastName: 'Wiewióra', deceased: true, notes: SRC, ...o, label: o.label || `${o.firstName} ${o.lastName || 'Wiewióra'}` }; };
  const sibs = (list, id) => list.filter(x => x !== id).map(R);

  const pawelKids = ['w_marcin', 'w_jan_1812', 'w_walenty_s', 'w_antoni', 'w_wojciech', 'w_jozef_s', 'w_andrzej_s', 'w_szymon'];
  const janKids = ['franciszek_dziad', 'w_katarzyna_j', 'w_jozef_j', 'w_andrzej_j'];
  const janStKids = ['w_pawel_1786', 'w_franciszek_p', 'w_franciszka_l'];

  // Jan and Jadwiga (oldest known generation)
  put({ id: 'w_jan_st', firstName: 'Jan', gender: 'male', role: 'Najstarszy znany przodek Wiewiórów', spouses: [M('w_jadwiga')], children: janStKids.map(R) });
  put({ id: 'w_jadwiga', firstName: 'Jadwiga', maidenName: 'Czarnalewicz', gender: 'female', role: 'Najstarsza znana przodkini Wiewiórów', spouses: [M('w_jan_st')], children: janStKids.map(R) });
  // Paweł and his siblings
  put({ id: 'w_pawel_1786', firstName: 'Paweł', gender: 'male', born: '1786', died: '1832-12-20', notes: 'Zmarł w Czernidłach. ' + SRC,
    parents: [R('w_jan_st'), R('w_jadwiga')], siblings: sibs(janStKids, 'w_pawel_1786'), spouses: [M('w_zofia')], children: pawelKids.map(R) });
  put({ id: 'w_franciszek_p', firstName: 'Franciszek', gender: 'male', parents: [R('w_jan_st'), R('w_jadwiga')], siblings: sibs(janStKids, 'w_franciszek_p') });
  put({ id: 'w_franciszka_l', firstName: 'Franciszka', lastName: 'Lichocka', maidenName: 'Wiewióra', gender: 'female', parents: [R('w_jan_st'), R('w_jadwiga')], siblings: sibs(janStKids, 'w_franciszka_l') });
  put({ id: 'w_zofia', firstName: 'Zofia', maidenName: 'Lichocka', gender: 'female', spouses: [M('w_pawel_1786')], children: pawelKids.map(R) });
  // Jan (1812) and his siblings
  put({ id: 'w_jan_1812', firstName: 'Jan', gender: 'male', born: '1812', died: '1873', birthPlace: czernidla,
    notes: 'Urodzony w Czernidłach. Ślub 21.07.1832 z Magdaleną z d. Nojek. Zmarł w Cieciszewie (par. Słomczyn). ' + SRC,
    stops: [cieciszew], parents: [R('w_pawel_1786'), R('w_zofia')], siblings: sibs(pawelKids, 'w_jan_1812'), spouses: [M('w_magdalena')], children: janKids.map(R) });
  put({ id: 'w_magdalena', firstName: 'Magdalena', maidenName: 'Nojek', gender: 'female', notes: 'Ślub 21.07.1832 z Janem Wiewiórą. ' + SRC,
    spouses: [M('w_jan_1812')], children: janKids.map(R) });
  for (const [id, firstName] of [['w_marcin', 'Marcin'], ['w_walenty_s', 'Walenty'], ['w_antoni', 'Antoni Bartłomiej'], ['w_wojciech', 'Wojciech'], ['w_jozef_s', 'Józef'], ['w_andrzej_s', 'Andrzej'], ['w_szymon', 'Szymon']]) {
    put({ id, firstName, gender: 'male', parents: [R('w_pawel_1786'), R('w_zofia')], siblings: sibs(pawelKids, id) });
  }
  // Jan's children
  for (const [id, firstName, gender] of [['w_katarzyna_j', 'Katarzyna', 'female'], ['w_jozef_j', 'Józef', 'male'], ['w_andrzej_j', 'Andrzej', 'male']]) {
    put({ id, firstName, gender, parents: [R('w_jan_1812'), R('w_magdalena')], siblings: sibs(janKids, id) });
  }
  // Link the existing Franciszek (1836–1914)
  const fd = byId.franciszek_dziad;
  out.franciszek_dziad = { ...fd, parents: [R('w_jan_1812'), R('w_magdalena')], siblings: sibs(janKids, 'franciszek_dziad'),
    notes: [fd.notes, 'Syn Jana (1812–1873) i Magdaleny z d. Nojek: poszlaka, bo na liście dzieci Jana w Geni jest Franciszek bez dat, a rok 1836 do tego pasuje.'].filter(Boolean).join(' ') };

  for (const id of Object.keys(out)) if (id !== 'franciszek_dziad' && byId[id]) throw new Error('już istnieje ' + id);
  const after = { ...byId, ...out };
  const inv = { parents: 'children', children: 'parents', spouses: 'spouses', siblings: 'siblings' };
  const errs = [];
  for (const p of Object.values(after)) for (const k of Object.keys(inv)) for (const r of p[k] || []) {
    const q = after[r.id];
    if (!q) errs.push(`${p.id}.${k} -> brak ${r.id}`);
    else if (!(q[inv[k]] || []).some(x => x.id === p.id)) errs.push(`${p.id}.${k} -> ${r.id} bez odwrotnego`);
  }
  if (errs.length) return { errs };
  const body = { put: Object.values(out), remove: [] };
  if (DRY) return { cieciszew, count: body.put.length, ids: body.put.map(p => p.id) };
  const res = await fetch('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.text() };
})
