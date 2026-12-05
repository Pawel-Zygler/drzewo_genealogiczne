// Runs dodaj-wiewiorow.js against the production tree from Node (GitHub Actions).
import fs from 'node:fs';
const BASE = 'https://drzewo-genealogiczne.zygler-pawel.workers.dev';
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o = {}) => realFetch(u.startsWith('/') ? BASE + u : u,
  { ...o, headers: { 'user-agent': 'drzewo-genealogiczne-migracja/1.0', ...(o.headers || {}) } });
const run = eval(fs.readFileSync(new URL('./' + (process.env.SKRYPT || 'dodaj-wiewiorow.js'), import.meta.url), 'utf8'));
const dry = await run(true);
console.log('DRY', JSON.stringify(dry));
if (dry.errs) process.exit(1);
if (process.env.WRITE !== '1') process.exit(0);
const res = await run(false);
console.log('WRITE', JSON.stringify(res));
if (res.status !== 200) process.exit(1);
const tree = await fetch('/api/tree', { cache: 'no-store' }).then(r => r.json());
const ppl = Array.isArray(tree.people) ? tree.people : Object.values(tree.people);
const f = ppl.find(p => p.id === (process.env.SPRAWDZ || 'franciszek'));
console.log('PO', ppl.length, 'osób; Franek:', JSON.stringify({ born: f.born, died: f.died, deathPlace: f.deathPlace, burial: f.burial, notes: f.notes }));
