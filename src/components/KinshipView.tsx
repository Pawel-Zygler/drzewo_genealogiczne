import { useMemo, useState } from 'react';
import type { TreeStore } from '../data/store';
import type { Person } from '../data/treeOps';
import { lifeSpan, useTree } from '../data/useTree';
import { bloodPath, kinPath, kinWord, relationName, type KinStep } from '../data/kinship';
import { defaultPedigreeRoot } from '../data/pedigree';
import { maidenLine, pickLabel } from '../data/names';
import { faceOf } from './PersonNode';
import PersonPanel from './PersonPanel';
import StoreBadge from './StoreBadge';

/** The most distant blood relative (else the most distant in-law): a good first example of what the view does. */
function farthest(byId: Map<string, Person>, from: string): string | null {
  let best: string | null = null;
  let score = 0;
  for (const id of byId.keys()) {
    const blood = bloodPath(byId, from, id);
    const p = blood || kinPath(byId, from, id);
    const s = p ? (blood ? 1000 : 0) + p.length * (relationName(p, byId) ? 2 : 1) : 0;
    if (s > score) {
      score = s;
      best = id;
    }
  }
  return best;
}

/** Version 6: how two people are related, as one thread of relatives between them. */
export default function KinshipView({ store }: { store: TreeStore }) {
  const { nodes, byId, photos, error, setError } = useTree(store);
  const [fromId, setFromId] = useState<string | null>(null);
  const [toId, setToId] = useState<string | null>(null);
  const [panelId, setPanelId] = useState<string | null | undefined>(undefined);

  // Ty, or Ty's child when Ty has no parents entered (then both sides of the family are within reach).
  const a = fromId && byId.has(fromId) ? fromId : nodes ? defaultPedigreeRoot(nodes) : null;
  const autoB = useMemo(() => (a ? farthest(byId, a) : null), [byId, a]);
  const b = toId && byId.has(toId) ? toId : autoB;

  const shortest = useMemo(() => (a && b ? kinPath(byId, a, b) : null), [byId, a, b]);
  const blood = useMemo(() => (a && b ? bloodPath(byId, a, b) : null), [byId, a, b]);
  const sameAsShortest = !!shortest && !!blood && shortest.map(s => s.person.id).join() === blood.map(s => s.person.id).join();
  const people = useMemo(() => [...(nodes || [])].sort((x, y) => x.label.localeCompare(y.label, 'pl')), [nodes]);

  const pickers = (
    <div className="alt-toolbar">
      <label className="alt-field">
        <span>Od:</span>
        <select value={a || ''} onChange={e => setFromId(e.target.value)} aria-label="Pierwsza osoba">
          {people.map(p => (
            <option key={p.id} value={p.id}>{pickLabel(p, nodes || [])}</option>
          ))}
        </select>
      </label>
      <button
        className="kin-swap"
        aria-label="Zamień osoby"
        title="Zamień osoby"
        onClick={() => {
          setFromId(b);
          setToId(a);
        }}
      >
        ⇄
      </button>
      <label className="alt-field">
        <span>Do:</span>
        <select value={b || ''} onChange={e => setToId(e.target.value)} aria-label="Druga osoba">
          {people.map(p => (
            <option key={p.id} value={p.id}>{pickLabel(p, nodes || [])}</option>
          ))}
        </select>
      </label>
      <StoreBadge store={store} />
    </div>
  );

  const card = (p: Person, end: boolean) => (
    <button key={p.id} className={`kin-card${end ? ' end' : ''}${p.deceased ? ' gone' : ''}`} onClick={() => setPanelId(p.id)}>
      {faceOf(p, photos) && <img src={faceOf(p, photos)!} alt="" />}
      <span>
        <strong>{p.deceased && !p.label.includes('†') ? `${p.label} †` : p.label}</strong>
        {maidenLine(p) && <em>{maidenLine(p)}</em>}
        {lifeSpan(p) && <small>{lifeSpan(p)}</small>}
      </span>
    </button>
  );

  const chain = (start: Person, steps: KinStep[], title: string, note?: string) => (
    <section className="kin-chain" aria-label={title}>
      <h3>{title}</h3>
      {note && <p className="kin-note">{note}</p>}
      <ol>
        <li>{card(start, true)}</li>
        {steps.map((s, i) => (
          <li key={`${s.person.id}-${i}`}>
            <span className={`kin-link ${s.kind === 'spouse' ? 'marriage' : 'blood'}`}>{kinWord(s.kind, s.person.gender)}</span>
            {card(s.person, i === steps.length - 1)}
          </li>
        ))}
      </ol>
    </section>
  );

  const A = a ? byId.get(a) : undefined;
  const B = b ? byId.get(b) : undefined;
  const name = relationName(blood ?? shortest, byId);

  return (
    <div className="alt-view kin-view">
      {pickers}
      <div className="alt-scroll kin-body">
        {nodes === null && !error && <div className="tree-loading">Wczytywanie drzewa…</div>}
        {A && B && (
          <>
            <header className="kin-answer">
              <p className="kin-q">
                Kim jest <b>{B.label}</b> dla: <b>{A.label}</b>?
              </p>
              {a === b ? (
                <h2>To ta sama osoba</h2>
              ) : !shortest ? (
                <h2>Nie łączy ich żadna zapisana relacja</h2>
              ) : (
                <h2>{name ?? (blood ? 'krewny w dalszej linii' : 'rodzina przez małżeństwo')}</h2>
              )}
              {shortest && a !== b && (
                <p className="kin-sub">
                  {blood
                    ? `Spokrewnieni po krwi, ${blood.length} ${blood.length === 1 ? 'krok' : blood.length < 5 ? 'kroki' : 'kroków'} w drzewie.`
                    : 'Nie są spokrewnieni po krwi; łączy ich małżeństwo.'}
                </p>
              )}
            </header>
            <div className="kin-chains">
              {shortest && a !== b && chain(A, blood ?? shortest, blood ? 'Po krwi' : 'Najkrótsza droga')}
              {shortest && blood && !sameAsShortest && chain(A, shortest, 'Najkrótsza droga', 'Krótsza, ale przez małżeństwo.')}
            </div>
          </>
        )}
      </div>
      {error && <div className="tree-toast" role="alert" onClick={() => setError(null)}>{error}</div>}
      {panelId !== undefined && nodes && (
        <PersonPanel
          personId={panelId}
          nodes={nodes}
          photos={photos}
          store={store}
          onSelect={id => setPanelId(id === null ? undefined : id)}
          onFocus={id => setToId(id)}
          onError={setError}
        />
      )}
    </div>
  );
}
