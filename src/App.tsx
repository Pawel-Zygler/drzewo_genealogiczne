import { lazy, Suspense, useEffect, useState } from 'react';
import RelativesTreeViewer from './components/RelativesTreeViewer';
import ChalkboardTree from './components/ChalkboardTree';
import PedigreeChart from './components/PedigreeChart';
import FamilyFocus from './components/FamilyFocus';
import KinshipView from './components/KinshipView';
import TimelineView from './components/TimelineView';
import SnapshotPicker, { dayLabel } from './components/SnapshotPicker';
import TreeHeader from './components/TreeHeader';
import GapsPanel, { GapsButton } from './components/GapsPanel';

// The map brings its own country outlines, so it loads only when opened.
const MapView = lazy(() => import('./components/MapView'));
import { createLocalStore, createStore, NoAccessError, type TreeStore } from './data/store';

// Ids stay as they were (links with ?widok=N keep working); the order is the one shown in the header.
// "Drzewo" covers two layouts: by family (2) and the whole tree at once (1, the former "Klasyczny", the default).
const VERSIONS = [
  { id: '2', label: 'Drzewo', title: 'Potomkowie rodów albo całe drzewo naraz', tab: true },
  { id: '1', label: 'Drzewo', title: 'Całe drzewo naraz', tab: false },
  { id: '4', label: 'Wokół osoby', title: 'Jedna osoba i jej najbliżsi; kliknij krewnego, aby do niego przejść', tab: true },
  { id: '3', label: 'Rodowód', title: 'Przodkowie jednej osoby: schemat albo wachlarz', tab: true },
  { id: '6', label: 'Pokrewieństwo', title: 'Jak dwie osoby są spokrewnione: nitka krewnych między nimi', tab: true },
  { id: '7', label: 'Oś życia', title: 'Kto żył kiedy, na tle historii', tab: true },
  { id: '5', label: 'Mapa', title: 'Miejsca zamieszkania jednej osoby i droga między nimi', tab: true },
] as const;
type Version = (typeof VERSIONS)[number]['id'];
const tabOf = (v: Version): Version => (v === '1' ? '2' : v);

// The app always opens on Drzewo → Całość → Wszystkie rodziny. Only an explicit ?widok=N in the
// link picks another view (switching views writes it into the address, so a reload keeps the view).
// A view remembered in this browser no longer wins: it used to hide the default from people who
// had once clicked another tab.
const DEFAULT_VERSION: Version = '1';

function initialVersion(): Version {
  const fromUrl = new URLSearchParams(window.location.search).get('widok');
  return VERSIONS.some(x => x.id === fromUrl) ? (fromUrl as Version) : DEFAULT_VERSION;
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
      // Not allowed everywhere (e.g. inside the Claude artifact frame); the choice still works without it.
      const url = new URL(window.location.href);
      url.searchParams.set('widok', v);
      window.history.replaceState(null, '', url);
    } catch {}
  };

  const viewStore = snapshotDay ? snapshotStore : store;

  const layoutSwitch = (
    <span className="alt-seg" role="group" aria-label="Układ drzewa">
      <button className={version === '2' ? 'on' : ''} aria-pressed={version === '2'} onClick={() => choose('2')}>
        Rodami
      </button>
      <button className={version === '1' ? 'on' : ''} aria-pressed={version === '1'} onClick={() => choose('1')}>
        Całość
      </button>
    </span>
  );

  return (
    <div className={`app-container v${version}`}>
      <header className="header slim">
        <TreeHeader store={viewStore} />
        <nav className="version-switch" aria-label="Widok drzewa">
          {VERSIONS.filter(v => v.tab).map(v => (
            <button
              key={v.id}
              className={tabOf(version) === v.id ? 'on' : ''}
              aria-pressed={tabOf(version) === v.id}
              title={v.title}
              onClick={() => choose(v.id === '2' && version === '1' ? '1' : v.id)}
            >
              {v.label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          {store && !snapshotDay && <GapsButton store={store} open={gapsOpen} onToggle={() => setGapsOpen(o => !o)} />}
          {cloudflare && <SnapshotPicker value={snapshotDay} onChange={setSnapshotDay} />}
        </div>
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
          <ChalkboardTree key={snapshotDay ?? 'live'} store={viewStore} layoutSwitch={layoutSwitch} />
        ) : version === '4' ? (
          <FamilyFocus key={snapshotDay ?? 'live'} store={viewStore} />
        ) : version === '7' ? (
          <TimelineView key={snapshotDay ?? 'live'} store={viewStore} />
        ) : version === '6' ? (
          <KinshipView key={snapshotDay ?? 'live'} store={viewStore} />
        ) : version === '3' ? (
          <PedigreeChart key={snapshotDay ?? 'live'} store={viewStore} />
        ) : (
          <RelativesTreeViewer key={snapshotDay ?? 'live'} store={viewStore} layoutSwitch={layoutSwitch} />
        )}
      </main>
    </div>
  );
}

export default App;
