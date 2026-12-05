import { formatDate } from './dates';
import { useEffect, useMemo, useState } from 'react';
import type { Person } from './treeOps';
import type { Photos, TreeStore } from './store';

/** Live tree data, photos and a transient error message, shared by the alternative views. */
export function useTree(store: TreeStore) {
  const [nodes, setNodes] = useState<Person[] | null>(null);
  const [photos, setPhotos] = useState<Photos>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const offNodes = store.subscribe(setNodes, e => {
      console.error(e);
      setError('Nie udało się połączyć z bazą danych drzewa.');
    });
    const offPhotos = store.subscribePhotos(setPhotos);
    return () => {
      offNodes();
      offPhotos();
    };
  }, [store]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(t);
  }, [error]);

  const byId = useMemo(() => new Map((nodes || []).map(n => [n.id, n])), [nodes]);

  return { nodes, byId, photos, error, setError };
}

/** "1916 – 1990", "ur. 1916", "† 1990" or '' from the optional date fields. */
export function lifeSpan(p: Pick<Person, 'born' | 'died'>): string {
  const born = formatDate(p.born);
  const died = formatDate(p.died);
  if (born && died) return `${born} – ${died}`;
  if (born) return `ur. ${born}`;
  if (died) return `† ${died}`;
  return '';
}

const yearOf = (raw?: string) => {
  const m = (raw || '').match(/\b(1[5-9]\d\d|20\d\d)\b/);
  return m ? m[1] : '';
};

/** Years only, for cards, as MyHeritage, Ancestry and FamilySearch show them: "1864–1942",
 *  "1864–?" (died, date unknown), "ur. 1980" (living), "† 1942" or ''. */
export function lifeYears(p: Pick<Person, 'born' | 'died' | 'deceased' | 'role'>): string {
  let born = yearOf(p.born);
  // Many older entries only say "ur. 1916" in the description.
  if (!born) born = (p.role || '').match(/\bur\.\s*(\d{4})\b/)?.[1] || '';
  const died = yearOf(p.died);
  if (born && died) return `${born}–${died}`;
  if (born) return p.deceased ? `${born}–?` : `ur. ${born}`;
  if (died) return `† ${died}`;
  return '';
}
