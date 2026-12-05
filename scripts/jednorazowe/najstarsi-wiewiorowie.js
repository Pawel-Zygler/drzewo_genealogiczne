// Fills in the oldest Wiewióra generation from MyHeritage (witryna rodzin Urynowicz i Sobieraj):
// Jan (b. Pieskowa Skała, włodarz in Obórki, d. 25.08.1821 Obórki), Jadwiga z d. Czarnalewicz (1744–1814),
// dates of Franciszka (1789) and Franciszek (1795–1836), and a new daughter Katarzyna Bujańczyk z d. Wiewióra (1782–1840).
(async (DRY) => {
  const tree = await fetch('/api/tree', { cache: 'no-store' }).then(r => r.json());
  const ppl = Array.isArray(tree.people) ? tree.people : Object.values(tree.people);
  const byId = Object.fromEntries(ppl.map(p => [p.id, structuredClone(p)]));
  for (const id of ['w_jan_st', 'w_jadwiga', 'w_pawel_1786', 'w_franciszek_p', 'w_franciszka_l']) if (!byId[id]) throw new Error('brak ' + id);
  if (byId.w_katarzyna_b) throw new Error('już istnieje w_katarzyna_b');

  const geo = async (name, q, fallback) => {
    try {
      const rows = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=pl&countrycodes=pl&q=' + encodeURIComponent(q)).then(r => r.json());
      if (rows[0]) return { name, lat: Math.round(+rows[0].lat * 1e4) / 1e4, lon: Math.round(+rows[0].lon * 1e4) / 1e4 };
    } catch {}
    return { name, ...fallback };
  };
  const pieskowa = await geo('Pieskowa Skała', 'Pieskowa Skała, Sułoszowa', { lat: 50.2447, lon: 19.7797 });
  const oborki = await geo('Obórki (par. Słomczyn)', 'Obórki, Konstancin-Jeziorna', { lat: 52.1167, lon: 21.1667 });

  const SRC = 'Źródło: MyHeritage, witryna rodzin Urynowicz i Sobieraj.';
  const R = id => ({ id, type: 'blood' });
  const out = {};
  const touch = id => (out[id] ||= byId[id]);
  const addNote = (p, text) => { if (!(p.notes || '').includes(text)) p.notes = [p.notes, text].filter(Boolean).join(' '); };

  const jan = touch('w_jan_st');
  jan.birthPlace = pieskowa;
  jan.died = '1821-08-25';
  jan.deathPlace = oborki;
  addNote(jan, 'Włodarz (zarządca robót folwarcznych) we wsi Obórki w dobrach Obory. Pieskowa Skała i Obory należały w XVIII w. do Wielopolskich.');
  addNote(jan, SRC);

  const jad = touch('w_jadwiga');
  jad.born = '1744';
  jad.died = '1814';
  addNote(jad, 'Rok urodzenia 1744 jest wątpliwy: przy synu Franciszku (1795) miałaby 51 lat.');
  addNote(jad, SRC);

  const fl = touch('w_franciszka_l');
  fl.born = '1789';
  addNote(fl, SRC);
  const fp = touch('w_franciszek_p');
  fp.born = '1795';
  fp.died = '1836';
  addNote(fp, 'Nie mylić z Franciszkiem (1836–1914).');
  addNote(fp, SRC);

  const kids = [...new Set([...(jan.children || []).map(c => c.id), 'w_katarzyna_b'])];
  out.w_katarzyna_b = {
    id: 'w_katarzyna_b', branch: byId.w_pawel_1786.branch || 'franciszek', firstName: 'Katarzyna', lastName: 'Bujańczyk', maidenName: 'Wiewióra',
    label: 'Katarzyna Bujańczyk', gender: 'female', born: '1782', died: '1840', deceased: true, notes: SRC,
    parents: [R('w_jan_st'), R('w_jadwiga')], children: [], spouses: [], siblings: kids.filter(x => x !== 'w_katarzyna_b').map(R),
  };
  for (const id of ['w_jan_st', 'w_jadwiga']) {
    const p = touch(id);
    if (!p.children.some(c => c.id === 'w_katarzyna_b')) p.children.push(R('w_katarzyna_b'));
  }
  for (const id of kids) if (id !== 'w_katarzyna_b') {
    const p = touch(id);
    if (!p.siblings.some(s => s.id === 'w_katarzyna_b')) p.siblings.push(R('w_katarzyna_b'));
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
  if (DRY) return { count: body.put.length, people: body.put.map(p => ({ id: p.id, born: p.born, died: p.died, birthPlace: p.birthPlace, deathPlace: p.deathPlace, notes: p.notes })) };
  const res = await fetch('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.text() };
})
