import { useMemo } from 'react';
import type { TreeStore } from '../data/store';
import { useTree } from '../data/useTree';
import { chronicleReach, joinPl, treeStats, type TreeStats } from '../data/stats';

/** Title, how far back the chronicle goes, and the families in the tree. Counts were dropped from the header: they took a third of a phone screen. */
export default function TreeHeader({ store }: { store: TreeStore | null }) {
  return <div className="header-text">{store ? <WithStats store={store} /> : <h1>Drzewo genealogiczne</h1>}</div>;
}

function WithStats({ store }: { store: TreeStore }) {
  const { nodes } = useTree(store);
  const s = useMemo(() => (nodes ? treeStats(nodes) : null), [nodes]);
  return (
    <>
      <div className="header-title-row">
        <h1>Drzewo genealogiczne</h1>
        {s && <Reach s={s} />}
      </div>
      {s && <About s={s} />}
    </>
  );
}

/** The oldest year and the number of generations, worked out from the data. */
function Reach({ s }: { s: TreeStats }) {
  const r = chronicleReach(s);
  if (!r) return null;
  return (
    <span className="chronicle-reach" title={r.title}>
      {r.text}
    </span>
  );
}

function About({ s }: { s: TreeStats }) {
  if (s.people === 0) return <p className="header-about">Drzewo jest jeszcze puste. Dodaj pierwszą osobę.</p>;
  return (
    <p className="header-about" title={`${s.people} osób w drzewie`}>
      {s.families_named.length ? `Rodziny ${joinPl(s.families_named)}.` : ''}
    </p>
  );
}
