import { useMemo } from 'react';
import type { TreeStore } from '../data/store';
import { useTree } from '../data/useTree';
import { joinPl, treeStats } from '../data/stats';

/** Title and the families in the tree. Counts were dropped from the header: they took a third of a phone screen. */
export default function TreeHeader({ store }: { store: TreeStore | null }) {
  return (
    <div className="header-text">
      <h1>Drzewo genealogiczne</h1>
      {store && <About store={store} />}
    </div>
  );
}

function About({ store }: { store: TreeStore }) {
  const { nodes } = useTree(store);
  const s = useMemo(() => (nodes ? treeStats(nodes) : null), [nodes]);
  if (!s) return null;
  if (s.people === 0) return <p className="header-about">Drzewo jest jeszcze puste. Dodaj pierwszą osobę.</p>;
  return (
    <p className="header-about" title={`${s.people} osób w drzewie`}>
      {s.families_named.length ? `Rodziny ${joinPl(s.families_named)}.` : ''}
    </p>
  );
}
