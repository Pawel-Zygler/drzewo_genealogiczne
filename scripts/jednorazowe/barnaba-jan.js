// Barnaba Jan Wiewióra (= w_jan_st) from MyHeritage "Kostrzewa Web Site": main data now from this source,
// older values (Pieskowa Skała, d. 25.08.1821 Obórki) kept in notes. Adds his parents Szymon and Regina,
// brother Józef, and second wife Krystyna z d. Stawieńska (wedding 5.08.1815, Słomczyn).
(async (DRY) => {
  const tree = await fetch('/api/tree', { cache: 'no-store' }).then(r => r.json());
  const ppl = Array.isArray(tree.people) ? tree.people : Object.values(tree.people);
  const byId = Object.fromEntries(ppl.map(p => [p.id, structuredClone(p)]));
  for (const id of ['w_jan_st', 'w_jadwiga']) if (!byId[id]) throw new Error('brak ' + id);
  for (const id of ['w_szymon_st', 'w_regina', 'w_jozef_st', 'w_krystyna']) if (byId[id]) throw new Error('już istnieje ' + id);
  if ((byId.w_jan_st.parents || []).length) throw new Error('w_jan_st ma już rodziców');

  const geo = async (name, q, fallback) => {
    try {
      const rows = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=pl&countrycodes=pl&q=' + encodeURIComponent(q)).then(r => r.json());
      if (rows[0]) return { name, lat: Math.round(+rows[0].lat * 1e4) / 1e4, lon: Math.round(+rows[0].lon * 1e4) / 1e4 };
    } catch {}
    return { name, ...fallback };
  };
  const slemien = await geo('Ślemień (pow. żywiecki)', 'Ślemień, powiat żywiecki', { lat: 49.7183, lon: 19.3653 });
  const slomczyn = await geo('Słomczyn (pow. czerski)', 'Słomczyn, Konstancin-Jeziorna', { lat: 52.0786, lon: 21.1428 });

  const SRC = 'Źródło: MyHeritage, Kostrzewa Web Site.';
  const R = id => ({ id, type: 'blood' });
  const M = id => ({ id, type: 'married' });
  const out = {};
  const touch = id => (out[id] ||= byId[id]);
  const note = (id, ...texts) => { const p = touch(id); for (const t of texts) if (!(p.notes || '').includes(t)) p.notes = [p.notes, t].filter(Boolean).join(' '); };
  const base = { branch: byId.w_jan_st.branch || 'franciszek', children: [], spouses: [], siblings: [], parents: [], deceased: true, lastName: 'Wiewióra' };

  // Jan -> Barnaba Jan, main data from Kostrzewa Web Site.
  const jan = touch('w_jan_st');
  jan.notes = (jan.notes || '')
    .replace(/ ?Kostrzewa Web Site podaje: Barnaba Jan, ur\. 1756, zm\. 1818 \(witryna Urynowicz i Sobieraj: zm\. 25\.08\.1821 w Obórkach\)\./, '')
    .trim();
  Object.assign(jan, { firstName: 'Barnaba Jan', label: 'Barnaba Jan Wiewióra', born: '1756-06-16', birthPlace: slemien, died: '1818-09-21', deathPlace: slomczyn });
  note('w_jan_st',
    'Data urodzenia przybliżona (około 16.06.1756).',
    'Witryna Urynowicz i Sobieraj podaje inaczej: urodzony w Pieskowej Skale, zmarł 25.08.1821 w Obórkach. Wcześniej w drzewie był też rok urodzenia 1766 (źródło nieznane).',
    'Ślemień (państwo żywieckie) i Pieskowa Skała należały w XVIII w. do Wielopolskich.',
    SRC);

  // Jadwiga: 1745 per this source.
  const jad = touch('w_jadwiga');
  jad.born = '1745';
  jad.notes = (jad.notes || '').replace('Rok urodzenia 1744 jest wątpliwy: przy synu Franciszku (1795) miałaby 51 lat.', 'Inne źródło podaje rok urodzenia 1744. Przy synu Franciszku (1795) miałaby około 50 lat, więc rok lub matka Franciszka mogą być błędne.').trim();

  // Parents and brother.
  out.w_szymon_st = { ...base, id: 'w_szymon_st', firstName: 'Szymon', label: 'Szymon Wiewióra', gender: 'male', born: '1710', died: '1814',
    notes: 'Według źródła żył 104 lata; daty do sprawdzenia. ' + SRC, spouses: [M('w_regina')], children: [R('w_jan_st'), R('w_jozef_st')] };
  out.w_regina = { ...base, id: 'w_regina', firstName: 'Regina', maidenName: 'Cichosz', label: 'Regina Wiewióra', gender: 'female', born: '1720', died: '1814',
    notes: 'Przy narodzinach syna Józefa (1733) miałaby 13 lat; daty do sprawdzenia. ' + SRC, spouses: [M('w_szymon_st')], children: [R('w_jan_st'), R('w_jozef_st')] };
  out.w_jozef_st = { ...base, id: 'w_jozef_st', firstName: 'Józef', label: 'Józef Wiewióra', gender: 'male', born: '1733', died: '1793', notes: SRC,
    parents: [R('w_szymon_st'), R('w_regina')], siblings: [R('w_jan_st')] };
  jan.parents = [R('w_szymon_st'), R('w_regina')];
  if (!jan.siblings.some(s => s.id === 'w_jozef_st')) jan.siblings.push(R('w_jozef_st'));

  // Second wife Krystyna, wedding 5.08.1815 in Słomczyn.
  const wed = { date: '1815-08-05', place: 'Parafia św. Zygmunta w Słomczynie' };
  out.w_krystyna = { ...base, id: 'w_krystyna', firstName: 'Krystyna', maidenName: 'Stawieńska', label: 'Krystyna Wiewióra', gender: 'female', born: '1742', died: '1832',
    notes: 'Druga żona Barnaby Jana. Wcześniej I voto Jagneziak, II voto Zduńczyk. ' + SRC,
    spouses: [M('w_jan_st')], marriages: [{ spouseId: 'w_jan_st', ...wed }] };
  if (!jan.spouses.some(s => s.id === 'w_krystyna')) jan.spouses.push(M('w_krystyna'));
  jan.marriages = [...(jan.marriages || []).filter(m => m.spouseId !== 'w_krystyna'), { spouseId: 'w_krystyna', ...wed }];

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
  if (DRY) return { count: body.put.length, people: body.put.map(p => ({ id: p.id, label: p.label, born: p.born, died: p.died, birthPlace: p.birthPlace, deathPlace: p.deathPlace, marriages: p.marriages, notes: p.notes })) };
  const res = await fetch('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.text() };
})
