// Paweł Wiewióra (1785–1832) and his family from MyHeritage "Kostrzewa Web Site" (5 Dec 2026).
// Fills in dates, the 1808 wedding, adds Piotr, Brygida (half-sister, z d. Korytek) and Marianna.
// Where the new source disagrees with earlier ones, the earlier value stays and the difference goes into notes.
(async (DRY) => {
  const tree = await fetch('/api/tree', { cache: 'no-store' }).then(r => r.json());
  const ppl = Array.isArray(tree.people) ? tree.people : Object.values(tree.people);
  const byId = Object.fromEntries(ppl.map(p => [p.id, structuredClone(p)]));
  const need = ['w_jan_st', 'w_jadwiga', 'w_pawel_1786', 'w_zofia', 'w_katarzyna_b', 'w_franciszka_l', 'w_franciszek_p',
    'w_marcin', 'w_jan_1812', 'w_walenty_s', 'w_antoni', 'w_wojciech', 'w_jozef_s', 'w_andrzej_s', 'w_szymon'];
  for (const id of need) if (!byId[id]) throw new Error('brak ' + id);
  for (const id of ['w_piotr', 'w_brygida', 'w_marianna']) if (byId[id]) throw new Error('już istnieje ' + id);

  const SRC = 'Źródło: MyHeritage, Kostrzewa Web Site.';
  const R = id => ({ id, type: 'blood' });
  const out = {};
  const touch = id => (out[id] ||= byId[id]);
  const note = (id, ...texts) => { const p = touch(id); for (const t of texts) if (!(p.notes || '').includes(t)) p.notes = [p.notes, t].filter(Boolean).join(' '); };
  const set = (id, fields) => Object.assign(touch(id), fields);
  const oborki = byId.w_jan_st.deathPlace?.lat ? { ...byId.w_jan_st.deathPlace } : { name: 'Obórki (par. Słomczyn)', lat: 52.1214, lon: 21.1696 };

  // Paweł: exact birth, wedding 22.10.1808 in Obórki.
  set('w_pawel_1786', { born: '1785-10-16', birthPlace: oborki });
  note('w_pawel_1786', 'Inne źródło (Geni) podawało rok urodzenia 1786.', SRC);
  for (const [a, b] of [['w_pawel_1786', 'w_zofia'], ['w_zofia', 'w_pawel_1786']]) {
    const p = touch(a);
    p.marriages = [...(p.marriages || []).filter(m => m.spouseId !== b), { spouseId: b, date: '1808-10-22', place: 'Obórki (par. Słomczyn)' }];
  }
  set('w_zofia', { born: '1791', died: '1854' });
  note('w_zofia', SRC);

  // Parents: conflicts recorded, not overwritten.
  note('w_jan_st', 'Kostrzewa Web Site podaje: Barnaba Jan, ur. 1756, zm. 1818 (witryna Urynowicz i Sobieraj: zm. 25.08.1821 w Obórkach).');
  note('w_jadwiga', 'Kostrzewa Web Site podaje rok urodzenia 1745 i nazwisko Czernalewicz; wcześniej była dwa razy zamężna z mężczyznami o nazwisku Korytek (z pierwszego małżeństwa córka Brygida, 1778).');
  note('w_katarzyna_b', 'Kostrzewa Web Site podaje: Katarzyna Bojańczyk v. Szewczyk, 1781–1840.');

  // New siblings of Paweł.
  const sibsOfPawel = (byId.w_jan_st.children || []).map(c => c.id);
  const base = { branch: byId.w_pawel_1786.branch || 'franciszek', children: [], spouses: [], deceased: true, notes: SRC };
  out.w_piotr = { ...base, id: 'w_piotr', firstName: 'Piotr', lastName: 'Wiewióra', label: 'Piotr Wiewióra', gender: 'male', born: '1785',
    parents: [R('w_jan_st'), R('w_jadwiga')], siblings: [] };
  out.w_brygida = { ...base, id: 'w_brygida', firstName: 'Brygida', lastName: 'Osuch', maidenName: 'Korytek', label: 'Brygida Osuch', gender: 'female',
    born: '1778', died: '1828', notes: 'Siostra przyrodnia Pawła: córka Jadwigi z pierwszego małżeństwa (z Korytkiem). Po mężach Osuch, Wiśniewska. ' + SRC,
    parents: [R('w_jadwiga')], siblings: [] };
  const janKids = [...sibsOfPawel, 'w_piotr'];
  const jadKids = [...new Set([...(byId.w_jadwiga.children || []).map(c => c.id), 'w_piotr', 'w_brygida'])];
  for (const id of ['w_jan_st']) touch(id).children = janKids.map(R);
  touch('w_jadwiga').children = jadKids.map(R);
  for (const a of jadKids) {
    const p = touch(a);
    for (const b of jadKids) if (a !== b && !p.siblings.some(s => s.id === b)) p.siblings.push(R(b));
  }

  // Paweł's children: dates; Marianna is new; "Antoni Bonifacy" vs "Antoni Bartłomiej" noted.
  const kidDates = { w_marcin: ['1810', '1811'], w_walenty_s: ['1818', '1889'], w_antoni: ['1820', '1885'], w_jozef_s: ['1823'], w_andrzej_s: ['1825'], w_wojciech: ['1829'], w_szymon: ['1832'] };
  for (const [id, [born, died]] of Object.entries(kidDates)) {
    const p = touch(id);
    if (!p.born) p.born = born;
    if (died && !p.died) p.died = died;
    note(id, SRC);
  }
  note('w_antoni', 'Kostrzewa Web Site podaje drugie imię Bonifacy (Geni: Bartłomiej).');
  out.w_marianna = { ...base, id: 'w_marianna', firstName: 'Marianna', lastName: 'Olczak', maidenName: 'Wiewióra', label: 'Marianna Olczak', gender: 'female',
    born: '1815', died: '1868', notes: 'Po mężach Olczak, Kanak. ' + SRC, parents: [R('w_pawel_1786'), R('w_zofia')], siblings: [] };
  const pKids = [...new Set([...(byId.w_pawel_1786.children || []).map(c => c.id), 'w_marianna'])];
  for (const id of ['w_pawel_1786', 'w_zofia']) touch(id).children = pKids.map(R);
  for (const a of pKids) {
    const p = touch(a);
    for (const b of pKids) if (a !== b && !p.siblings.some(s => s.id === b)) p.siblings.push(R(b));
  }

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
  if (DRY) return { count: body.put.length, people: body.put.map(p => ({ id: p.id, born: p.born, died: p.died, marriages: p.marriages, notes: p.notes })) };
  const res = await fetch('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.text() };
})
