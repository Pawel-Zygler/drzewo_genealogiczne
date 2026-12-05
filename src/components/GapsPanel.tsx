import { useEffect, useMemo, useState } from 'react';
import type { TreeStore } from '../data/store';
import { useTree } from '../data/useTree';
import { findGaps, KIND_LABEL, undated, type Gap, type GapKind } from '../data/gaps';
import PersonPanel from './PersonPanel';

/** Header button with the number of things to fill in; opens the list. */
export function GapsButton({ store, open, onToggle }: { store: TreeStore; open: boolean; onToggle: () => void }) {
  const { nodes } = useTree(store);
  const count = useMemo(() => (nodes ? findGaps(nodes).length : 0), [nodes]);
  if (!nodes || store.readOnly) return null;
  return (
    <button className={`gaps-button${open ? ' on' : ''}`} aria-pressed={open} aria-controls="gaps-panel" onClick={onToggle}>
      <span className="gaps-long">Do uzupełnienia</span>
      <span className="gaps-short" aria-hidden="true">Braki</span>
      {count > 0 && <span className="gaps-count">{count}</span>}
    </button>
  );
}

type Filter = 'all' | GapKind;

/** "Do uzupełnienia": gaps in the tree, each with a one-click fix where one is safe to suggest. */
export default function GapsPanel({ store, onClose }: { store: TreeStore; onClose: () => void }) {
  const { nodes, photos, error, setError } = useTree(store);
  const [filter, setFilter] = useState<Filter>('all');
  const [personId, setPersonId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const gaps = useMemo(() => (nodes ? findGaps(nodes) : []), [nodes]);
  const noDate = useMemo(() => (nodes ? undated(nodes) : []), [nodes]);
  const kinds = (['link', 'date', 'name', 'order'] as GapKind[]).filter(k => gaps.some(g => g.kind === k));
  const shown = filter === 'all' ? gaps : gaps.filter(g => g.kind === filter);

  useEffect(() => {
    if (personId) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, personId]);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 5000);
    return () => clearTimeout(t);
  }, [done]);

  if (!nodes) return null;

  if (personId) {
    return (
      <PersonPanel
        personId={personId}
        nodes={nodes}
        photos={photos}
        store={store}
        canFocus={false}
        onSelect={id => setPersonId(id)}
        onFocus={() => {}}
        onError={setError}
      />
    );
  }

  const apply = async (g: Gap) => {
    if (!g.fix) return;
    setBusy(g.key);
    try {
      await store.update(g.fix);
      setDone(`Gotowe: ${g.fixLabel?.toLowerCase()}.`);
    } catch (e) {
      console.error(e);
      setError('Nie udało się zapisać zmiany. Spróbuj ponownie.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <aside className="person-panel gaps-panel" id="gaps-panel" aria-label="Do uzupełnienia">
      <div className="panel-close-bar">
        <button className="panel-close" aria-label="Zamknij" onClick={onClose}>
          ×
        </button>
      </div>
      <h2>Do uzupełnienia</h2>
      <p className="gaps-intro">
        {gaps.length
          ? 'Braki i pomyłki, które widać w danych. Przycisk zmienia drzewo dopiero po kliknięciu; każda zmiana trafia też do nocnej kopii.'
          : 'Nie widzę braków do poprawienia.'}
      </p>
      {kinds.length > 1 && (
        <div className="gaps-filter" role="group" aria-label="Rodzaj">
          <button className={filter === 'all' ? 'on' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            Wszystkie ({gaps.length})
          </button>
          {kinds.map(k => (
            <button key={k} className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {KIND_LABEL[k][0].toUpperCase() + KIND_LABEL[k].slice(1)} ({gaps.filter(g => g.kind === k).length})
            </button>
          ))}
        </div>
      )}
      {(done || error) && (
        <p className={error ? 'gaps-msg err' : 'gaps-msg'} role="status">
          {error || done}
        </p>
      )}
      <ul className="gaps-list">
        {shown.map(g => (
          <li key={g.key}>
            <p>{g.text}</p>
            <div className="gaps-actions">
              <span className="gaps-kind">{KIND_LABEL[g.kind]}</span>
              <button className="link-btn" onClick={() => setPersonId(g.people[0])}>
                Pokaż
              </button>
              {g.fix && (
                <button className="primary" disabled={busy !== null} onClick={() => apply(g)}>
                  {busy === g.key ? 'Zapisuję…' : g.fixLabel}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {noDate.length > 0 && (
        <details className="gaps-undated">
          <summary>
            Bez daty urodzenia: {noDate.length} z {nodes.length} osób
          </summary>
          <p>Wystarczy sam rok. Daty są potrzebne na Osi życia.</p>
          <div className="gaps-chips">
            {noDate.map(p => (
              <button key={p.id} onClick={() => setPersonId(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
        </details>
      )}
    </aside>
  );
}
