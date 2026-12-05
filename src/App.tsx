import { lazy, Suspense, useEffect, useState } from 'react';
import RelativesTreeViewer from './components/RelativesTreeViewer';
import ChalkboardTree from './components/ChalkboardTree';
import PedigreeChart from './components/PedigreeChart';
import FamilyFocus from './components/FamilyFocus';
import SnapshotPicker, { dayLabel } from './components/SnapshotPicker';
import TreeHeader from './components/TreeHeader';
import GapsPanel, { GapsButton } from './components/GapsPanel';

// The map brings its own country outlines, so it loads only when opened.
const MapView = lazy(() => import('./components/MapView'));
import { createLocalStore, createStore, NoAccessError, type TreeStore } from './data/store';

// Ids stay as they were (links with ?widok=N keep working); the order is the one shown in the header.
const VERSIONS = [
  { id: '2', label: 'Tablica', title: 'Potomkowie od założycieli rodu' },
  { id: '4', label: 'Wokół osoby', title: 'Jedna osoba i jej najbliżsi; kliknij krewnego, aby do niego przejść' },
  { id: '3', label: 'Rodowód', title: 'Przodkowie jednej osoby, numerowani jak w tablicy rodowodowej' },
  { id: '1', label: 'Klasyczny', title: 'Całe drzewo z portretami' },
  { id: '5', label: 'Mapa', title: 'Miejsca zamieszkania jednej osoby i droga między nimi' },
] as const;
type Version = (typeof VERSIONS)[number]['id'];

const LS_VERSION = 'drzewo.widok';

function initialVersion(): Version {
  const fromUrl = new URLSearchParams(window.location.search).get('widok');
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LS_VERSION);
  } catch {}
  const v = fromUrl || saved;
  return VERSIONS.some(x => x.id === v) ? (v as Version) : VERSIONS[0].id;
}

function App() {
  const [store, setStore] = useState<TreeStore | null>(null);
  const [noAccess, setNoAccess] = useState(false);
  const [version, setVersion] = useState<Version>(initialVersion);
  // A daily copy picked for read-only viewing; null = the current tree (always the default).
  const [snapshotDay, setSnapshotDay] = useState<string | null>(null);
  const [snapshotStore, setSnapshotStore] = useState<TreeStore | null>(null);
  const cloudflare = import.meta.env.MODE === 'cloudflare';
  const [gapsOpen, setGapsOpen] = useState(false);

  useEffect(() => {
    if (!snapshotDay) return setSnapshotStore(null);
    let live = true;
    import('./data/cloudflareStore')
      .then(m => m.createSnapshotStore(snapshotDay))
      .then(s => live && setSnapshotStore(s))
      .catch(e => {
        console.error(e);
        if (live) setSnapshotDay(null);
      });
    return () => {
      live = false;
    };
  }, [snapshotDay]);

  useEffect(() => {
    createStore()
      .then(setStore)
      .catch(e => {
        if (e instanceof NoAccessError) return setNoAccess(true);
        console.error('Shared storage unavailable, using local mode', e);
        setStore(createLocalStore());
      });
  }, []);

  const choose = (v: Version) => {
    setVersion(v);
    try {
      localStorage.setItem(LS_VERSION, v);
    } catch {}
    try {
      // Not allowed everywhere (e.g. inside the Claude artifact frame); the choice still works without it.
      const url = new URL(window.location.href);
      url.searchParams.set('widok', v);
      window.history.replaceState(null, '', url);
    } catch {}
  };

  const viewStore = snapshotDay ? snapshotStore : store;

  return (
    <div className={`app-container v${version}`}>
      <header className="header">
        <TreeHeader store={viewStore} />
        <p className="row-hint">Widok drzewa</p>
        <nav className="version-switch" aria-label="Wersja widoku">
          {VERSIONS.map(v => (
            <button
              key={v.id}
              className={version === v.id ? 'on' : ''}
              aria-pressed={version === v.id}
              title={v.title}
              onClick={() => choose(v.id)}
            >
              {v.label}
            </button>
          ))}
        </nav>
        {cloudflare && <SnapshotPicker value={snapshotDay} onChange={setSnapshotDay} />}
        {store && !snapshotDay && <GapsButton store={store} open={gapsOpen} onToggle={() => setGapsOpen(o => !o)} />}
      </header>
      {gapsOpen && store && !snapshotDay && <GapsPanel store={store} onClose={() => setGapsOpen(false)} />}
      {snapshotDay && (
        <div className="snapshot-banner" role="status">
          Oglądasz kopię drzewa z {dayLabel(snapshotDay)} (zapisaną o północy). Nie można jej zmienić ani usunąć.
          <button onClick={() => setSnapshotDay(null)}>Wróć do aktualnej wersji</button>
        </div>
      )}
      <main className="tree-container">
        {!viewStore ? (
          noAccess ? (
            <div className="tree-empty">
              <h2>Brak dostępu do wspólnego drzewa</h2>
              <p>Zaloguj się do Claude kontem, któremu udostępniono to drzewo, i odśwież stronę.</p>
            </div>
          ) : (
            <div className="tree-loading">Wczytywanie…</div>
          )
        ) : version === '5' ? (
          <Suspense fallback={<div className="tree-loading">Wczytywanie mapy…</div>}>
            <MapView key={snapshotDay ?? 'live'} store={viewStore} />
          </Suspense>
        ) : version === '2' ? (
          <ChalkboardTree key={snapshotDay ?? 'live'} store={viewStore} />
        ) : version === '4' ? (
          <FamilyFocus key={snapshotDay ?? 'live'} store={viewStore} />
        ) : version === '3' ? (
          <PedigreeChart key={snapshotDay ?? 'live'} store={viewStore} />
        ) : (
          <RelativesTreeViewer key={snapshotDay ?? 'live'} store={viewStore} />
        )}
      </main>
    </div>
  );
}

export default App;
