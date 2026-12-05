// Moves wedding, death place and burial from notes into the new fields (PR "ślub, miejsce śmierci, pochówek").
(async (DRY) => {
  const tree = await fetch('/api/tree', { cache: 'no-store' }).then(r => r.json());
  const ppl = Array.isArray(tree.people) ? tree.people : Object.values(tree.people);
  const byId = Object.fromEntries(ppl.map(p => [p.id, structuredClone(p)]));
  const need = ['walenty', 'agnieszka', 'franciszek', 'franciszek_dziad', 'malgorzata_molak', 'w_jan_1812', 'w_magdalena', 'w_pawel_1786'];
  for (const id of need) if (!byId[id]) throw new Error('brak ' + id);
  const out = {};
  const touch = id => (out[id] ||= byId[id]);
  const cut = (id, ...bits) => {
    const p = touch(id);
    let n = p.notes || '';
    for (const b of bits) n = n.replace(b, '');
    n = n.replace(/\s{2,}/g, ' ').trim();
    if (n) p.notes = n; else delete p.notes;
  };
  const wed = (a, b, date, place) => {
    for (const [x, y] of [[a, b], [b, a]]) {
      const p = touch(x);
      if (!p.spouses.some(r => r.id === y)) throw new Error(`${x} i ${y} nie są małżeństwem`);
      p.marriages = [...(p.marriages || []).filter(m => m.spouseId !== y), { spouseId: y, date, place }];
    }
  };
  const czernidla = byId.malgorzata_molak.birthPlace || { name: 'Czernidła' };

  // Walenty and Agnieszka: wedding 1886 in Czernidła, Walenty buried in Słomczyn.
  wed('walenty', 'agnieszka', '1886', 'Czernidła (par. Słomczyn)');
  touch('walenty').burial = 'Cmentarz w Słomczynie';
  cut('walenty', 'Urodzony w Czernidłach (par. Słomczyn).', 'Ślub w 1886 w Czernidłach.', 'Pochowany na cmentarzu w Słomczynie.');
  // Franek: died in Opacz, buried in Skolimów.
  touch('franciszek').deathPlace = { name: 'Opacz', lat: 52.1044, lon: 21.1666 };
  touch('franciszek').burial = 'Cmentarz Skolimów';
  cut('franciszek', 'Zmarł w Opaczy.', 'Pochowany na cmentarzu w Skolimowie.');
  // Franciszek and Małgorzata: wedding 1860 in Czernidła; she died in Czernidła.
  wed('franciszek_dziad', 'malgorzata_molak', '1860', 'Czernidła');
  touch('malgorzata_molak').deathPlace = czernidla;
  cut('malgorzata_molak', 'Ślub w 1860 w Czernidłach.', 'Zmarła w Czernidłach.');
  // Jan and Magdalena: wedding 21.07.1832; Jan died in Cieciszew (was a stop on the map).
  wed('w_jan_1812', 'w_magdalena', '1832-07-21', '');
  const jan = touch('w_jan_1812');
  const cie = (jan.stops || []).find(s => s.name === 'Cieciszew') || { name: 'Cieciszew' };
  jan.deathPlace = { ...cie, name: 'Cieciszew (par. Słomczyn)' };
  jan.stops = (jan.stops || []).filter(s => s.name !== 'Cieciszew');
  if (!jan.stops.length) delete jan.stops;
  cut('w_jan_1812', 'Urodzony w Czernidłach.', 'Ślub 21.07.1832 z Magdaleną z d. Nojek.', 'Zmarł w Cieciszewie (par. Słomczyn).');
  cut('w_magdalena', 'Ślub 21.07.1832 z Janem Wiewiórą.');
  // Paweł died in Czernidła.
  touch('w_pawel_1786').deathPlace = czernidla;
  cut('w_pawel_1786', 'Zmarł w Czernidłach.');

  for (const p of Object.values(out)) for (const m of p.marriages || []) if (!m.place) delete m.place;
  const body = { put: Object.values(out), remove: [] };
  if (DRY) return { count: body.put.length, people: body.put.map(p => ({ id: p.id, notes: p.notes, deathPlace: p.deathPlace?.name, burial: p.burial, marriages: p.marriages })) };
  const res = await fetch('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.text() };
})
