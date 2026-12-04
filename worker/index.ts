// Cloudflare Worker for the public tree: serves the built app (./dist) and a
// small JSON API backed by a D1 database, so every family member edits the
// same tree.
//
//   GET    /api/tree           { version, people: Person[], photos: {id: dataUrl} }  (ETag = version)
//   POST   /api/changes        { put: Person[], remove: string[] }  -> { version }
//   PUT    /api/photos/:id     { data: "data:image/jpeg;base64,..." } -> { version }
//   DELETE /api/photos/:id     -> { version }
//   GET    /api/snapshots      [{ day, at, people }]   daily copies, newest first (read-only)
//   GET    /api/snapshots/:day { day, at, people: Person[], photos: {id: dataUrl} }
//
// Every day at 00:00 Europe/Warsaw a cron trigger copies the whole tree into
// `snapshots` / `snapshot_photos`. There is no API to change or delete a copy.
//
// If the secret EDIT_KEY is set, writes need the header `X-Edit-Key: <EDIT_KEY>`.
// Reading is always public. Every change to people stores the previous version
// in the `history` table, so a bad edit can be rolled back.

import seed from './seed.json';
import { checkPerson, checkPhoto, ID_RE } from './validate';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  EDIT_KEY?: string;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, data TEXT NOT NULL, at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, kind TEXT NOT NULL, before TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS snapshots (day TEXT PRIMARY KEY, at TEXT NOT NULL, people TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS snapshot_photos (day TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (day, id))`,
];

const TZ = 'Europe/Warsaw';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Date ("2026-12-04") and hour (0-23) of `ms` in Polish time. */
export function warsawClock(ms: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms))
      .map(p => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** Copies the current tree into the snapshot for `day`. Never overwrites an existing copy. */
export async function takeSnapshot(db: D1Database, day: string, at = new Date().toISOString()) {
  const exists = await db.prepare(`SELECT 1 FROM snapshots WHERE day = ?`).bind(day).first();
  if (exists) return false;
  const [people, photos] = await db.batch<{ id: string; data: string }>([
    db.prepare(`SELECT id, data FROM people ORDER BY id`),
    db.prepare(`SELECT id, data FROM photos`),
  ]);
  const list = people.results.map(r => ({ ...JSON.parse(r.data), id: r.id }));
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO snapshots (day, at, people) VALUES (?, ?, ?)`).bind(day, at, JSON.stringify(list)),
    ...photos.results.map(r =>
      db.prepare(`INSERT OR IGNORE INTO snapshot_photos (day, id, data) VALUES (?, ?, ?)`).bind(day, r.id, r.data),
    ),
  ]);
  return true;
}

let ready: Promise<void> | null = null;

/** Creates the tables and fills them with the family's data the first time only. */
async function ensureDb(db: D1Database) {
  await db.batch(SCHEMA.map(s => db.prepare(s)));
  const seeded = await db.prepare(`SELECT v FROM meta WHERE k = 'seeded'`).first<{ v: number }>();
  if (seeded) return addExamplePlaces(db);
  const now = new Date().toISOString();
  await db.batch([
    ...seed.people.map(p => db.prepare(`INSERT OR IGNORE INTO people (id, data) VALUES (?, ?)`).bind(p.id, JSON.stringify(p))),
    ...Object.entries(seed.photos as Record<string, string>).map(([id, data]) =>
      db.prepare(`INSERT OR IGNORE INTO photos (id, data, at) VALUES (?, ?, ?)`).bind(id, data, now),
    ),
    db.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('version', 1)`),
    db.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('seeded', 1)`),
  ]);
}

/**
 * One time only, on a tree seeded before the map existed: gives Paweł the example places from
 * the seed file (he asked for them), unless places were already typed in for him.
 */
export async function addExamplePlaces(db: D1Database) {
  const done = await db.prepare(`SELECT v FROM meta WHERE k = 'places_example'`).first();
  if (done) return fixExamplePlaces(db);
  const example = (seed.people as Record<string, unknown>[]).find(p => p.id === 'pawel');
  const row = await db.prepare(`SELECT data FROM people WHERE id = 'pawel'`).first<{ data: string }>();
  const mark = db.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('places_example', 1)`);
  // A tree that gets the example now gets it with the right points, so there is nothing to fix later.
  await db.batch([db.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('places_example_fix', 1)`)]);
  const person = row ? (JSON.parse(row.data) as Record<string, unknown>) : null;
  if (!example || !person || person.birthPlace || person.residence || person.stops) return void (await db.batch([mark]));
  const next = { ...person, birthPlace: example.birthPlace, stops: example.stops, residence: example.residence };
  await db.batch([
    db.prepare(`INSERT INTO history (at, kind, before) VALUES (?, 'people', ?)`).bind(new Date().toISOString(), JSON.stringify({ before: [person], put: ['pawel'], remove: [] })),
    db.prepare(`UPDATE people SET data = ? WHERE id = 'pawel'`).bind(JSON.stringify(next)),
    bumpVersion(db),
    mark,
  ]);
}

/** The first example put Opacz and Lipowiec at guessed points; these are the points it used. */
const GUESSED = { birthPlace: [53.4686, 21.1283], residence: [52.1778, 20.8947] } as const;

/**
 * One time only: moves Paweł's Lipowiec and Opacz from the guessed points to the right ones
 * (Opacz by the Vistula near Konstancin-Jeziorna). A place edited by hand since is left alone.
 */
export async function fixExamplePlaces(db: D1Database) {
  const done = await db.prepare(`SELECT v FROM meta WHERE k = 'places_example_fix'`).first();
  if (done) return;
  const example = (seed.people as Record<string, unknown>[]).find(p => p.id === 'pawel');
  const row = await db.prepare(`SELECT data FROM people WHERE id = 'pawel'`).first<{ data: string }>();
  const mark = db.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('places_example_fix', 1)`);
  const person = row ? (JSON.parse(row.data) as Record<string, unknown>) : null;
  const next = { ...person };
  for (const k of ['birthPlace', 'residence'] as const) {
    const now = person?.[k] as { lat?: number; lon?: number } | undefined;
    if (example?.[k] && now && now.lat === GUESSED[k][0] && now.lon === GUESSED[k][1]) next[k] = example[k];
  }
  if (!person || JSON.stringify(next) === JSON.stringify(person)) return void (await db.batch([mark]));
  await db.batch([
    db.prepare(`INSERT INTO history (at, kind, before) VALUES (?, 'people', ?)`).bind(new Date().toISOString(), JSON.stringify({ before: [person], put: ['pawel'], remove: [] })),
    db.prepare(`UPDATE people SET data = ? WHERE id = 'pawel'`).bind(JSON.stringify(next)),
    bumpVersion(db),
    mark,
  ]);
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const bumpVersion = (db: D1Database) => db.prepare(`UPDATE meta SET v = v + 1 WHERE k = 'version'`);
const readVersion = async (db: D1Database) =>
  (await db.prepare(`SELECT v FROM meta WHERE k = 'version'`).first<{ v: number }>())?.v ?? 0;

async function getTree(db: D1Database, req: Request) {
  const version = await readVersion(db);
  const etag = `"v${version}"`;
  if (req.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers: { etag, 'cache-control': 'no-cache' } });
  }
  const [people, photos] = await db.batch<{ id: string; data: string }>([
    db.prepare(`SELECT id, data FROM people ORDER BY id`),
    db.prepare(`SELECT id, data FROM photos`),
  ]);
  return json(
    {
      version,
      people: people.results.map(r => ({ ...JSON.parse(r.data), id: r.id })),
      photos: Object.fromEntries(photos.results.map(r => [r.id, r.data])),
    },
    200,
    { etag, 'cache-control': 'no-cache' },
  );
}

async function postChanges(db: D1Database, req: Request) {
  const body = (await req.json().catch(() => null)) as { put?: unknown; remove?: unknown } | null;
  const put = Array.isArray(body?.put) ? body!.put : [];
  const remove = Array.isArray(body?.remove) ? body!.remove : [];
  if (!put.length && !remove.length) return json({ error: 'Brak zmian.' }, 400);
  if (put.length + remove.length > 500) return json({ error: 'Za dużo zmian naraz.' }, 400);
  for (const p of put) {
    const err = checkPerson(p);
    if (err) return json({ error: err }, 400);
  }
  if (!remove.every(id => typeof id === 'string' && ID_RE.test(id))) return json({ error: 'Niepoprawny identyfikator.' }, 400);

  const ids = [...new Set([...put.map(p => (p as { id: string }).id), ...(remove as string[])])];
  const before = await db
    .prepare(`SELECT id, data FROM people WHERE id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids)
    .all<{ id: string; data: string }>();

  const at = new Date().toISOString();
  await db.batch([
    db
      .prepare(`INSERT INTO history (at, kind, before) VALUES (?, 'people', ?)`)
      .bind(at, JSON.stringify({ before: before.results.map(r => JSON.parse(r.data)), put: put.map(p => (p as { id: string }).id), remove })),
    ...put.map(p =>
      db
        .prepare(`INSERT INTO people (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data`)
        .bind((p as { id: string }).id, JSON.stringify(p)),
    ),
    ...(remove as string[]).map(id => db.prepare(`DELETE FROM people WHERE id = ?`).bind(id)),
    bumpVersion(db),
  ]);
  return json({ version: await readVersion(db) });
}

async function photo(db: D1Database, req: Request, id: string) {
  if (!ID_RE.test(id)) return json({ error: 'Niepoprawny identyfikator.' }, 400);
  if (req.method === 'DELETE') {
    await db.batch([db.prepare(`DELETE FROM photos WHERE id = ?`).bind(id), bumpVersion(db)]);
    return json({ version: await readVersion(db) });
  }
  const body = (await req.json().catch(() => null)) as { data?: unknown } | null;
  const err = checkPhoto(body?.data);
  if (err) return json({ error: err }, 400);
  await db.batch([
    db
      .prepare(`INSERT INTO photos (id, data, at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, at = excluded.at`)
      .bind(id, body!.data as string, new Date().toISOString()),
    bumpVersion(db),
  ]);
  return json({ version: await readVersion(db) });
}

async function api(req: Request, env: Env, path: string): Promise<Response> {
  ready ??= ensureDb(env.DB).catch(e => {
    ready = null;
    throw e;
  });
  await ready;

  if (path === '/api/tree' && req.method === 'GET') return getTree(env.DB, req);
  if (path === '/api/snapshots' && req.method === 'GET') {
    const rows = await env.DB.prepare(`SELECT day, at, json_array_length(people) AS people FROM snapshots ORDER BY day DESC`).all();
    return json(rows.results);
  }
  const snap = path.match(/^\/api\/snapshots\/([^/]+)$/);
  if (snap && req.method === 'GET') {
    const day = decodeURIComponent(snap[1]);
    if (!DAY_RE.test(day)) return json({ error: 'Niepoprawna data.' }, 400);
    const row = await env.DB.prepare(`SELECT day, at, people FROM snapshots WHERE day = ?`).bind(day).first<{ day: string; at: string; people: string }>();
    if (!row) return json({ error: 'Nie ma kopii z tego dnia.' }, 404);
    const photos = await env.DB.prepare(`SELECT id, data FROM snapshot_photos WHERE day = ?`).bind(day).all<{ id: string; data: string }>();
    return json(
      { day: row.day, at: row.at, people: JSON.parse(row.people), photos: Object.fromEntries(photos.results.map(r => [r.id, r.data])) },
      200,
      { 'cache-control': 'public, max-age=3600' },
    );
  }

  const write = req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE';
  if (write && env.EDIT_KEY && req.headers.get('x-edit-key') !== env.EDIT_KEY) {
    return json({ error: 'Potrzebny jest kod rodziny, aby zapisywać zmiany.' }, 401);
  }
  if (path === '/api/changes' && req.method === 'POST') return postChanges(env.DB, req);
  const m = path.match(/^\/api\/photos\/([^/]+)$/);
  if (m && (req.method === 'PUT' || req.method === 'DELETE')) return photo(env.DB, req, decodeURIComponent(m[1]));
  return json({ error: 'Nie znaleziono.' }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await api(req, env, url.pathname);
      } catch (e) {
        console.error(e);
        return json({ error: 'Błąd serwera.' }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },

  // Cron runs at 22:00 and 23:00 UTC; only the run that falls on 00:00 in Poland
  // (winter or summer time) makes the copy, named after the new day.
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const { day, hour } = warsawClock(event.scheduledTime);
    if (hour !== 0) return;
    ctx.waitUntil(
      (async () => {
        ready ??= ensureDb(env.DB);
        await ready;
        await takeSnapshot(env.DB, day, new Date(event.scheduledTime).toISOString());
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
