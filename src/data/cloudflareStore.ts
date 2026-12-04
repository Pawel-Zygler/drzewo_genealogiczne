import { sanitize, type Person } from './treeOps';
import type { Photos, TreeStore } from './store';

// Storage for the Cloudflare build (npm run build:cloudflare): the tree lives in
// the Worker's D1 database (worker/index.ts), so everyone with the link sees and
// edits the same data. Other people's changes arrive by polling, which is cheap
// because the server answers 304 while nothing has changed.

const POLL_MS = 5000;
const LS_KEY = 'drzewo.kodRodziny';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function editKey(): string {
  try {
    return localStorage.getItem(LS_KEY) || '';
  } catch {
    return '';
  }
}

function askForKey(): boolean {
  const k = window.prompt('Aby zapisywać zmiany, wpisz kod rodziny:');
  if (!k) return false;
  try {
    localStorage.setItem(LS_KEY, k.trim());
  } catch {}
  return true;
}

/** Diff between two versions of the tree: people to write and ids to delete. */
export function diffNodes(before: Person[], next: Person[]) {
  const prevById = new Map(before.map(n => [n.id, n]));
  const nextIds = new Set(next.map(n => n.id));
  return {
    put: next.filter(n => !same(prevById.get(n.id), n)),
    remove: before.filter(n => !nextIds.has(n.id)).map(n => n.id),
  };
}

export function createCloudflareStore(base = ''): TreeStore {
  let current: Person[] = [];
  let photos: Photos = {};
  let etag = '';
  let loaded = false;
  const nodeSubs = new Set<(n: Person[]) => void>();
  const photoSubs = new Set<(p: Photos) => void>();
  const errorSubs = new Set<(e: unknown) => void>();
  let timer: ReturnType<typeof setInterval> | null = null;

  async function refresh() {
    try {
      const res = await fetch(`${base}/api/tree`, { headers: etag ? { 'if-none-match': etag } : {} });
      if (res.status === 304) return;
      if (!res.ok) throw new Error(`GET /api/tree ${res.status}`);
      etag = res.headers.get('etag') || '';
      const body = (await res.json()) as { people: Person[]; photos: Photos };
      current = sanitize(body.people);
      photos = body.photos || {};
      loaded = true;
      nodeSubs.forEach(cb => cb(current));
      photoSubs.forEach(cb => cb(photos));
    } catch (e) {
      if (!loaded) errorSubs.forEach(cb => cb(e));
      else console.warn('Tree refresh failed', e);
    }
  }

  function start() {
    if (timer) return;
    refresh();
    timer = setInterval(() => document.visibilityState !== 'hidden' && refresh(), POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
  }
  function onVisible() {
    if (document.visibilityState === 'visible') refresh();
  }
  function stopIfIdle() {
    if (nodeSubs.size || photoSubs.size || !timer) return;
    clearInterval(timer);
    timer = null;
    document.removeEventListener('visibilitychange', onVisible);
  }

  async function send(path: string, init: RequestInit, retried = false): Promise<void> {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', 'x-edit-key': editKey(), ...(init.headers || {}) },
    });
    if (res.status === 401 && !retried && askForKey()) return send(path, init, true);
    if (!res.ok) {
      const msg = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
      throw new Error(msg || `${init.method} ${path} ${res.status}`);
    }
  }

  return {
    mode: 'shared',

    subscribe(onNodes, onError) {
      nodeSubs.add(onNodes);
      errorSubs.add(onError);
      if (loaded) onNodes(current);
      start();
      return () => {
        nodeSubs.delete(onNodes);
        errorSubs.delete(onError);
        stopIfIdle();
      };
    },

    subscribePhotos(onPhotos) {
      photoSubs.add(onPhotos);
      if (loaded) onPhotos(photos);
      start();
      return () => {
        photoSubs.delete(onPhotos);
        stopIfIdle();
      };
    },

    async update(change) {
      await refresh(); // build the change on the newest tree
      const before = current;
      const next = sanitize(change(before));
      const { put, remove } = diffNodes(before, next);
      if (!put.length && !remove.length) return;
      await send('/api/changes', { method: 'POST', body: JSON.stringify({ put, remove }) });
      current = next;
      nodeSubs.forEach(cb => cb(current));
      await refresh();
    },

    async setPhoto(id, dataUrl) {
      const path = `/api/photos/${encodeURIComponent(id)}`;
      if (dataUrl) await send(path, { method: 'PUT', body: JSON.stringify({ data: dataUrl }) });
      else await send(path, { method: 'DELETE' });
      photos = { ...photos };
      if (dataUrl) photos[id] = dataUrl;
      else delete photos[id];
      photoSubs.forEach(cb => cb(photos));
      await refresh();
    },
  };
}

export interface SnapshotInfo {
  day: string;
  at: string;
  people: number;
}

/** Daily copies of the tree (newest first). Empty outside the Cloudflare build or on error. */
export async function listSnapshots(base = ''): Promise<SnapshotInfo[]> {
  try {
    const res = await fetch(`${base}/api/snapshots`);
    return res.ok ? ((await res.json()) as SnapshotInfo[]) : [];
  } catch {
    return [];
  }
}

/** A read-only store showing the tree as it was saved on `day`. */
export async function createSnapshotStore(day: string, base = ''): Promise<TreeStore> {
  const res = await fetch(`${base}/api/snapshots/${encodeURIComponent(day)}`);
  if (!res.ok) throw new Error(`GET /api/snapshots/${day} ${res.status}`);
  const body = (await res.json()) as { people: Person[]; photos: Photos };
  const nodes = sanitize(body.people);
  const photos = body.photos || {};
  const refuse = async () => {
    throw new Error('To jest kopia tylko do odczytu.');
  };
  return {
    mode: 'shared',
    readOnly: true,
    subscribe(onNodes) {
      onNodes(nodes);
      return () => {};
    },
    subscribePhotos(onPhotos) {
      onPhotos(photos);
      return () => {};
    },
    update: refuse,
    setPhoto: refuse,
  };
}
