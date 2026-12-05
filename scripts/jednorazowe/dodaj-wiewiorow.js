// Run on https://drzewo-genealogiczne.zygler-pawel.workers.dev (page context).
// DRY = true returns the payload only; DRY = false writes via /api/changes.
(async (DRY) => {
  const tree = await fetch('/api/tree', { cache: 'no-store' }).then(r => r.json());
  const ppl = Array.isArray(tree.people) ? tree.people : Object.values(tree.people);
  const byId = Object.fromEntries(ppl.map(p => [p.id, structuredClone(p)]));
  for (const id of ['walenty', 'agnieszka', 'ojciec_fl', 'franciszek', 'leon', 'f_zona_1']) if (!byId[id]) throw new Error('brak ' + id);
  const NEW = ['walenty_wladyslaw', 'aniela_w', 'jan_w', 'katarzyna_w', 'marianna_w', 'franciszek_dziad', 'malgorzata_molak', 'jan_w_1862', 'marianna_w_1866', 'agnieszka_w_1870', 'ludwik_w', 'franciszek_w_1876'];
  for (const id of NEW) if (byId[id]) throw new Error('już istnieje ' + id);

  // Geocode Czernidła the way the app does (OpenStreetMap); name only if not found.
  let czernidla = { name: 'Czernidła' };
  try {
    const rows = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&accept-language=pl&countrycodes=pl&q=' + encodeURIComponent('Czernidła, Konstancin-Jeziorna')).then(r => r.json());
    if (rows[0]) czernidla = { name: 'Czernidła', lat: Math.round(+rows[0].lat * 1e4) / 1e4, lon: Math.round(+rows[0].lon * 1e4) / 1e4 };
  } catch {}
  const SRC = 'Źródło: MyHeritage, witryna rodzin Urynowicz i Sobieraj.';
  const R = id => ({ id, type: 'blood' });
  const M = id => ({ id, type: 'married' });
  const person = (o) => ({ branch: 'franciszek', parents: [], children: [], spouses: [], siblings: [], lastName: 'Wiewióra', deceased: true, ...o, label: o.label || `${o.firstName} Wiewióra` });

  // Children of Walenty and Agnieszka (Franek's siblings), and of Franciszek and Małgorzata (Walenty's siblings).
  const franekKids = ['walenty_wladyslaw', 'aniela_w', 'jan_w', 'franciszek', 'leon', 'katarzyna_w', 'marianna_w'];
  const walentyKids = ['jan_w_1862', 'walenty', 'marianna_w_1866', 'agnieszka_w_1870', 'ludwik_w', 'franciszek_w_1876'];
  const sibs = (list, id) => list.filter(x => x !== id).map(R);

  const out = {};
  const put = p => { out[p.id] = p; };

  // Existing people
  put({ ...byId.walenty, label: 'Walenty Wiewióra', firstName: 'Walenty', lastName: 'Wiewióra', gender: 'male', deceased: true,
    born: '1864', died: '1942-01-15', birthPlace: czernidla, role: 'Pradziadek, ojciec Franka i Leona',
    notes: 'Urodzony w Czernidłach (par. Słomczyn). Ślub w 1886 w Czernidłach. Pochowany na cmentarzu w Słomczynie. ' + SRC,
    parents: [R('franciszek_dziad'), R('malgorzata_molak')], children: franekKids.map(R), siblings: sibs(walentyKids, 'walenty') });
  put({ ...byId.agnieszka, label: 'Agnieszka Wiewióra', firstName: 'Agnieszka', lastName: 'Wiewióra', maidenName: 'Penconek (Pęconek)', gender: 'female', deceased: true,
    born: '1864', died: '1964', role: 'Prababcia, matka Franka i Leona', notes: SRC, children: franekKids.map(R) });
  const franek = byId.franciszek;
  put({ ...franek, firstName: 'Franciszek', lastName: 'Wiewióra', deceased: true, born: '1893-08-10', died: '1971-01-20', birthPlace: czernidla,
    notes: [franek.notes, 'Zmarł w Opaczy. Pochowany na cmentarzu w Skolimowie. ' + SRC].filter(Boolean).join(' '),
    parents: [R('walenty'), R('agnieszka')], siblings: sibs(franekKids, 'franciszek') });
  put({ ...byId.leon, label: 'Leon Wiewióra', firstName: 'Leon', lastName: 'Wiewióra', gender: 'male', deceased: true, born: '1895', died: '1974',
    parents: [R('walenty'), R('agnieszka')], siblings: sibs(franekKids, 'leon') });
  put({ ...byId.f_zona_1, label: 'Franciszka Wiewióra', firstName: 'Franciszka', lastName: 'Wiewióra', maidenName: 'Jagnieziak', born: '1894',
    notes: [byId.f_zona_1.notes, 'Imię i nazwisko z MyHeritage (żona Franka ur. 1894). ' + SRC].filter(Boolean).join(' ') });

  // Franek's siblings
  const fk = (id, firstName, gender, born, died, notes) => put(person({ id, firstName, gender, born, ...(died ? { died } : {}), ...(notes ? { notes } : {}),
    parents: [R('walenty'), R('agnieszka')], siblings: sibs(franekKids, id) }));
  fk('walenty_wladyslaw', 'Walenty Władysław', 'male', '1887');
  fk('aniela_w', 'Aniela', 'female', '1890', '1899', 'Bliźniaczka Jana.');
  fk('jan_w', 'Jan', 'male', '1890', '1955', 'Bliźniak Anieli.');
  fk('katarzyna_w', 'Katarzyna', 'female', '1897');
  fk('marianna_w', 'Marianna', 'female', '1903');

  // Grandparents of Franek
  put(person({ id: 'franciszek_dziad', firstName: 'Franciszek', gender: 'male', born: '1836', died: '1914', role: 'Prapradziadek, ojciec Walentego',
    notes: SRC, spouses: [M('malgorzata_molak')], children: walentyKids.map(R) }));
  put(person({ id: 'malgorzata_molak', firstName: 'Małgorzata', maidenName: 'Molak', gender: 'female', born: '1841', died: '1909-11-07', birthPlace: czernidla,
    role: 'Praprababcia, matka Walentego', notes: 'Ślub w 1860 w Czernidłach. Zmarła w Czernidłach. ' + SRC,
    spouses: [M('franciszek_dziad')], children: walentyKids.map(R) }));

  // Walenty's siblings
  const wk = (id, firstName, gender, born, died) => put(person({ id, firstName, gender, born, ...(died ? { died } : {}),
    parents: [R('franciszek_dziad'), R('malgorzata_molak')], siblings: sibs(walentyKids, id) }));
  wk('jan_w_1862', 'Jan', 'male', '1862', '1862');
  wk('marianna_w_1866', 'Marianna', 'female', '1866');
  wk('agnieszka_w_1870', 'Agnieszka', 'female', '1870', '1878');
  wk('ludwik_w', 'Ludwik', 'male', '1873', '1878');
  wk('franciszek_w_1876', 'Franciszek', 'male', '1876', '1878');

  // Symmetry check over the resulting tree
  const after = { ...byId, ...out }; delete after.ojciec_fl;
  const inv = { parents: 'children', children: 'parents', spouses: 'spouses', siblings: 'siblings' };
  const errs = [];
  for (const p of Object.values(after)) for (const k of Object.keys(inv)) for (const r of p[k] || []) {
    const q = after[r.id];
    if (!q) errs.push(`${p.id}.${k} -> brak ${r.id}`);
    else if (!(q[inv[k]] || []).some(x => x.id === p.id)) errs.push(`${p.id}.${k} -> ${r.id} bez odwrotnego`);
  }
  if (errs.length) return { errs };
  const body = { put: Object.values(out), remove: ['ojciec_fl'] };
  if (DRY) return { czernidla, count: body.put.length, ids: body.put.map(p => p.id) };
  const res = await fetch('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.text() };
})
