import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalStore, seed, type Photos } from './store';
import { addPerson, deletePerson, removeRelation, updatePerson, type Person } from './treeOps';
import { expectConsistent } from '../test/family';

// Integration: the panel's operations going through the local store, the way
// the page saves them without a shared database.

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, String(v));
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

describe('local store', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const latest = (store: ReturnType<typeof createLocalStore>) => {
    let nodes: Person[] = [];
    store.subscribe(n => (nodes = n), () => {})();
    return nodes;
  };

  it('starts from the seed tree', () => {
    expect(latest(createLocalStore()).map(n => n.id)).toEqual(seed().map(n => n.id));
  });

  it('notifies subscribers and keeps changes after a reload', async () => {
    const store = createLocalStore();
    const seen: number[] = [];
    const off = store.subscribe(n => seen.push(n.length), () => {});
    let id = '';
    await store.update(ns => {
      const r = addPerson(ns, { label: 'Nowa Osoba', gender: 'female' }, { to: 'tosia', kind: 'sibling' });
      id = r.id;
      return r.nodes;
    });
    off();
    await store.update(ns => updatePerson(ns, id, { born: '2024' }));
    expect(seen).toEqual([seed().length, seed().length + 1]);

    const reloaded = latest(createLocalStore());
    expect(reloaded.find(n => n.id === id)).toMatchObject({ born: '2024', label: 'Nowa Osoba' });
    expectConsistent(reloaded);
  });

  it('runs a whole editing session without breaking the tree', async () => {
    const store = createLocalStore();
    const add = (to: string, kind: any, label: string, coParentId?: string) =>
      store.update(ns => addPerson(ns, { label, gender: 'male' }, { to, kind, coParentId }).nodes);
    await add('janek', 'spouse', 'Żona Janka');
    await add('janek', 'child', 'Wnuk', 'zona_janka');
    await add('tosia', 'sibling', 'Trzecie Dziecko');
    await store.update(ns => removeRelation(ns, 'pawel', 'gosia'));
    await store.update(ns => deletePerson(ns, 'trzecie_dziecko'));
    const ns = latest(store);
    expect(ns.find(n => n.id === 'wnuk')!.parents.map(r => r.id).sort()).toEqual(['janek', 'zona_janka']);
    expect(ns.find(n => n.id === 'pawel')!.spouses).toEqual([]);
    expect(ns.find(n => n.id === 'trzecie_dziecko')).toBeUndefined();
    expectConsistent(ns);
  });

  it('a refused link saves nothing', async () => {
    const store = createLocalStore();
    await expect(store.update(ns => addPerson(ns, { label: 'Trzeci Rodzic', gender: 'male' }, { to: 'tosia', kind: 'parent' }).nodes)).rejects.toThrow(
      'Ta osoba ma już dwoje rodziców.',
    );
    expect(latest(createLocalStore())).toHaveLength(seed().length);
  });

  it('adds, changes and removes photos, also after a reload', async () => {
    const store = createLocalStore();
    let photos: Photos = {};
    store.subscribePhotos(p => (photos = p));
    await store.setPhoto('tosia', 'data:image/jpeg;base64,AAA');
    expect(photos).toEqual({ tosia: 'data:image/jpeg;base64,AAA' });
    await store.setPhoto('tosia', 'data:image/jpeg;base64,BBB');
    let again: Photos = {};
    createLocalStore().subscribePhotos(p => (again = p));
    expect(again.tosia).toBe('data:image/jpeg;base64,BBB');
    await store.setPhoto('tosia', null);
    expect(photos).toEqual({});
  });

  it('recovers from a broken saved tree', () => {
    storage.setItem('drzewo.nodes.v1', '{not json');
    expect(latest(createLocalStore())).toHaveLength(seed().length);
  });

  it('drops links to people missing from the saved tree', () => {
    const ns = seed().filter(n => n.id !== 'gosia');
    storage.setItem('drzewo.nodes.v1', JSON.stringify(ns));
    const loaded = latest(createLocalStore());
    expect(loaded.find(n => n.id === 'pawel')!.spouses).toEqual([]);
    expectConsistent(loaded);
  });
});
