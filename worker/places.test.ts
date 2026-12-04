import { describe, expect, it } from 'vitest';
import { addExamplePlaces } from './index';

// A tiny stand-in for D1: just enough for the one-time example of Paweł's places.
function fakeDb(pawel: Record<string, unknown> | null, done = false) {
  const state = { pawel, done, version: 1, history: 0 };
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => {
      if (sql.includes('places_example')) return state.done ? { v: 1 } : null;
      return state.pawel ? { data: JSON.stringify(state.pawel) } : null;
    },
    run() {
      if (sql.startsWith('UPDATE people')) state.pawel = JSON.parse(args[0] as string);
      else if (sql.startsWith('UPDATE meta')) state.version++;
      else if (sql.includes('places_example')) state.done = true;
      else if (sql.includes('history')) state.history++;
    },
  });
  const db = { prepare: (sql: string) => stmt(sql), batch: async (list: { run(): void }[]) => list.forEach(s => s.run()) };
  return { db: db as unknown as D1Database, state };
}

const base = { id: 'pawel', label: 'Paweł (Ty)', role: 'edytowany opis' };

describe('addExamplePlaces', () => {
  it('adds the road from Lipowiec to Opacz once, keeping everything else about the person', async () => {
    const { db, state } = fakeDb(base);
    await addExamplePlaces(db);
    expect(state.pawel).toMatchObject({ role: 'edytowany opis', birthPlace: { name: 'Lipowiec' }, residence: { name: 'Opacz' } });
    expect((state.pawel!.stops as { name: string }[]).map(s => s.name)).toEqual(['Szczytno', 'Olsztyn', 'Warszawa', 'Londyn', 'Warszawa']);
    expect(state).toMatchObject({ done: true, version: 2, history: 1 });
  });

  it('never overwrites places already typed in, and never runs twice', async () => {
    const own = fakeDb({ ...base, residence: { name: 'Kraków' } });
    await addExamplePlaces(own.db);
    expect(own.state.pawel).toEqual({ ...base, residence: { name: 'Kraków' } });
    expect(own.state).toMatchObject({ done: true, version: 1 });

    const cleared = fakeDb(base, true); // the example was removed by hand later
    await addExamplePlaces(cleared.db);
    expect(cleared.state.pawel).toEqual(base);
  });

  it('does nothing when the person is gone', async () => {
    const { db, state } = fakeDb(null);
    await addExamplePlaces(db);
    expect(state).toMatchObject({ pawel: null, done: true, version: 1 });
  });
});
