import { useMemo } from 'react';
import type { TreeStore } from '../data/store';
import { useTree } from '../data/useTree';
import { joinPl, plural, treeStats } from '../data/stats';

/** Title, the families in the tree and a few numbers about it. */
export default function TreeHeader({ store }: { store: TreeStore | null }) {
  return (
    <div className="header-text">
      <h1>Drzewo genealogiczne</h1>
      {store ? <About store={store} /> : <p className="header-about">Wczytywanie…</p>}
    </div>
  );
}

function About({ store }: { store: TreeStore }) {
  const { nodes } = useTree(store);
  const s = useMemo(() => (nodes ? treeStats(nodes) : null), [nodes]);
  if (!s) return <p className="header-about">Wczytywanie…</p>;
  if (s.people === 0) return <p className="header-about">Drzewo jest jeszcze puste. Dodaj pierwszą osobę.</p>;

  const items: [string, string][] = [
    [String(s.people), plural(s.people, 'osoba', 'osoby', 'osób')],
    [String(s.generations), plural(s.generations, 'pokolenie', 'pokolenia', 'pokoleń')],
    [String(s.children), `${plural(s.children, 'dziecko', 'dzieci', 'dzieci')} w ${s.families} ${plural(s.families, 'rodzinie', 'rodzinach', 'rodzinach')}`],
    [String(s.deceased), plural(s.deceased, 'zmarła osoba', 'zmarłe osoby', 'zmarłych')],
  ];

  return (
    <>
      <p className="header-about">
        {s.families_named.length ? `Rodziny ${joinPl(s.families_named)}. ` : ''}
        <span className="header-hint">Kliknij osobę, aby zobaczyć szczegóły albo dopisać krewnych.</span>
      </p>
      <p className="row-hint">Drzewo w liczbach</p>
      <ul className="header-stats" aria-label="Drzewo w liczbach">
        {items.map(([n, label]) => (
          <li key={label}>
            <strong>{n}</strong> <span>{label}</span>
          </li>
        ))}
        {s.ancestors.length > 0 && (
          <li className="extra">
            najstarsi przodkowie: <strong>{joinPl(s.ancestors.map(p => p.label))}</strong>
          </li>
        )}
        {s.oldest && s.youngest && (
          <li className="extra" title={`Daty urodzenia są wpisane u ${s.dated} z ${s.people} osób`}>
            najstarszy: <strong>{s.oldest.year}</strong> {s.oldest.person.label}
          </li>
        )}
        {s.youngest && (
          <li className="extra" title={`Daty urodzenia są wpisane u ${s.dated} z ${s.people} osób`}>
            najmłodszy: <strong>{s.youngest.year}</strong> {s.youngest.person.label}
          </li>
        )}
      </ul>
    </>
  );
}
