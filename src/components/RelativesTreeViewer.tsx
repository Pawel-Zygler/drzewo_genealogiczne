import { useState, useMemo, useRef, useLayoutEffect, useCallback, useEffect, type ReactNode } from 'react';
import calcTree from 'relatives-tree';
import type { Person } from '../data/treeOps';
import type { Photos, TreeStore } from '../data/store';
import { layoutAll } from '../data/layout';
import PersonNode, { CARD_HEAD } from './PersonNode';
import PersonPanel from './PersonPanel';
import ZoomControls from './ZoomControls';
import StoreBadge from './StoreBadge';
import Icon from './Icon';

// relatives-tree works on a grid of half-node units: every node takes 2x2 cells
// and its connectors run through the centre of those cells. Positions and
// connector coordinates must therefore be multiplied by HALF the node size.
// Cards: name and years first, small picture (see PersonNode). Rows grow with the tallest card.
const NODE_WIDTH = 170;
const NODE_HEIGHT = 130;
const HALF_W = NODE_WIDTH / 2;
const HALF_H = NODE_HEIGHT / 2;
const CANVAS_PADDING = 40;
const CLUSTER_GAP_X = 120;
const CLUSTER_GAP_Y = 100;
const MAX_ROW_WIDTH = 2400;
const MIN_ZOOM = 0.2;
// Whole-tree view: a row grows when a caption under someone is long, so the line
// to the children always runs below every caption of the parents' row.
const BAR_GAP = 14; // space between the lowest caption and the line to the children
const PORTRAIT_TOP = NODE_HEIGHT / 2 - CARD_HEAD / 2; // card's top edge inside a node
const KID_GAP = 26; // space between that line and the children's cards

type Rows = { y: (half: number) => number; top: (half: number) => number; height: number };

/** Pixel rows for a whole-tree cluster (rows are 2 half-units apart; odd y = node centre, even y = line to the children,
 *  odd + .5 = under the captions). */
function rowsFor(res: { nodes: { id: string; top: number }[]; canvas: { height: number } }, captionH: Record<string, number>): Rows {
  const n = Math.max(1, res.canvas.height / 2);
  const bottom = new Array(n).fill(NODE_HEIGHT - BAR_GAP);
  res.nodes.forEach(nd => {
    const r = nd.top / 2;
    if (captionH[nd.id]) bottom[r] = Math.max(bottom[r], captionH[nd.id]);
  });
  const rowY = [0];
  const barY = [0];
  for (let r = 1; r < n; r++) {
    barY[r] = rowY[r - 1] + bottom[r - 1] + BAR_GAP;
    rowY[r] = Math.max(rowY[r - 1] + NODE_HEIGHT, barY[r] + KID_GAP - PORTRAIT_TOP);
  }
  return {
    // .5 = just under the captions of that row (where a single parent's line starts).
    y: half =>
      half % 1 ? rowY[Math.floor(half / 2)] + bottom[Math.floor(half / 2)] + 4 : half % 2 ? rowY[(half - 1) / 2] + NODE_HEIGHT / 2 : barY[half / 2],
    top: half => rowY[half / 2],
    height: rowY[n - 1] + Math.max(NODE_HEIGHT, bottom[n - 1]),
  };
}
const MAX_ZOOM = 1.5;

export default function RelativesTreeViewer({ store, layoutSwitch }: { store: TreeStore; layoutSwitch?: ReactNode }) {
  const [rootId, setRootId] = useState<string>('all');
  const [zoom, setZoom] = useState<number>(0.9);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [allNodes, setAllNodes] = useState<Person[] | null>(null);
  const [photos, setPhotos] = useState<Photos>({});
  // undefined = panel closed, null = adding a new unconnected person
  const [selectedId, setSelectedId] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  // Measured height of each person's portrait + caption (unscaled px), for the whole-tree rows.
  const [captionH, setCaptionH] = useState<Record<string, number>>({});
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const offNodes = store.subscribe(setAllNodes, e => {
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

  const nodeDataMap = useMemo(() => {
    const map = new Map<string, Person>();
    (allNodes || []).forEach(n => map.set(n.id, n));
    return map;
  }, [allNodes]);

  // The focused person may have been removed (possibly by another editor).
  const activeRoot = rootId === 'all' || nodeDataMap.has(rootId) ? rootId : 'all';

  const treeData = useMemo(() => {
    const rootId = activeRoot;
    if (!allNodes || allNodes.length === 0) return { clusters: [], width: 0, height: 0 };
    // A person's family ("Paweł i dzieci", …): relatives-tree picks who belongs to it, and the
    // same layout as the whole tree draws them, so couples, rows and lines follow the same rules
    // (man on the left, lines under captions) in every filter.
    let people = allNodes;
    if (rootId !== 'all') {
      try {
        const ids = new Set(calcTree(allNodes, { rootId }).nodes.map((n: { id: string }) => n.id));
        people = allNodes.filter(n => ids.has(n.id));
      } catch (e) {
        console.error('Error calculating tree for root:', rootId, e);
      }
    }

    // Every person appears exactly once.
    // (Covering the family with person-centred relatives-tree layouts drew whole
    // branches twice, e.g. when an in-law's parent was added.)
    const picked: any[] = layoutAll(people).map(res => ({ ...res, rows: rowsFor(res, captionH) }));

    const clusters: { res: any; offsetX: number; offsetY: number }[] = [];

    // Pack clusters left-to-right, wrapping into a new row when a row gets too wide,
    // so the overview doesn't turn into one extremely long horizontal strip.
    let cursorX = CANVAS_PADDING;
    let cursorY = CANVAS_PADDING;
    let rowHeight = 0;
    let maxWidth = 0;

    picked.forEach(res => {
      const clusterW = res.canvas.width * HALF_W;
      const clusterH = res.rows.height;

      if (cursorX > CANVAS_PADDING && cursorX + clusterW > MAX_ROW_WIDTH) {
        cursorX = CANVAS_PADDING;
        cursorY += rowHeight + CLUSTER_GAP_Y;
        rowHeight = 0;
      }

      clusters.push({ res, offsetX: cursorX, offsetY: cursorY });

      cursorX += clusterW + CLUSTER_GAP_X;
      rowHeight = Math.max(rowHeight, clusterH);
      maxWidth = Math.max(maxWidth, cursorX - CLUSTER_GAP_X);
    });

    return {
      clusters,
      width: maxWidth + CANVAS_PADDING,
      height: cursorY + rowHeight + CANVAS_PADDING,
    };
  }, [activeRoot, allNodes, captionH]);

  // Web fonts change how tall a card is: measure again once they have loaded, so the line to the
  // children never ends up across a card that grew after the first measurement.
  const [, setFontsTick] = useState(0);
  useEffect(() => {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts) return;
    const bump = () => setFontsTick(t => t + 1);
    fonts.ready.then(bump);
    fonts.addEventListener?.('loadingdone', bump);
    return () => fonts.removeEventListener?.('loadingdone', bump);
  }, []);

  // Measure captions after each render; only a real change triggers another layout.
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const next: Record<string, number> = {};
    el.querySelectorAll<HTMLElement>('[data-node-id]').forEach(n => {
      const inner = n.firstElementChild as HTMLElement | null;
      if (inner) next[n.dataset.nodeId!] = Math.ceil(inner.offsetHeight);
    });
    const keys = Object.keys(next);
    if (keys.length && keys.some(k => next[k] !== captionH[k])) setCaptionH(prev => ({ ...prev, ...next }));
  });

  // Scale the tree so its full width fits the visible area (never enlarging past 100%).
  const widthRef = useRef(0);
  widthRef.current = treeData.width;
  const fitToScreen = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !widthRef.current) return;
    const available = el.clientWidth - 16;
    const fit = Math.min(1, available / widthRef.current);
    setZoom(Math.max(MIN_ZOOM, Math.round(fit * 100) / 100));
    el.scrollTo({ left: 0, top: 0 });
  }, []);

  // Re-fit when the selected view changes, once the data arrives and on resize,
  // but not after every edit, so the view doesn't jump while someone is editing.
  const loaded = allNodes !== null;
  useLayoutEffect(() => {
    fitToScreen();
  }, [fitToScreen, activeRoot, loaded]);
  useEffect(() => {
    window.addEventListener('resize', fitToScreen);
    return () => window.removeEventListener('resize', fitToScreen);
  }, [fitToScreen]);

  const views = [
    { id: 'all', label: 'Wszystkie rodziny' },
    { id: 'pawel', label: 'Paweł i dzieci' },
    { id: 'gosia', label: 'Rodzina Gosi' },
    { id: 'franciszek', label: 'Dziadek Franek' },
  ].filter(v => v.id === 'all' || nodeDataMap.has(v.id));

  return (
    <div className="alt-view classic">
      {/* Toolbar: sits above the scroll area so it never covers the tree and wraps on narrow screens */}
      <div className="alt-toolbar">
        {layoutSwitch}
        <span className="alt-field">
          <span>Pokaż:</span>
          <span className="alt-seg">
            {views.map(v => (
              <button key={v.id} className={activeRoot === v.id ? 'on' : ''} aria-pressed={activeRoot === v.id} onClick={() => setRootId(v.id)}>
                {v.label}
              </button>
            ))}
          </span>
        </span>
        {!store.readOnly && <button className="alt-add" onClick={() => setSelectedId(null)}><Icon name="plus" /> Dodaj osobę</button>}
        <StoreBadge store={store} />
      </div>

      {/* Scrollable canvas */}
      <div ref={scrollRef} className="alt-scroll">
        {/* Sized to the zoomed tree so scrollbars match what is actually visible */}
        <div style={{ width: `${treeData.width * zoom}px`, height: `${treeData.height * zoom}px`, position: 'relative' }}>
          <div ref={canvasRef} style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            width: `${treeData.width}px`,
            height: `${treeData.height}px`,
            position: 'absolute',
            top: 0,
            left: 0,
          }}>
            {treeData.clusters.map((cluster, cIdx) => {
              const { res, offsetX, offsetY } = cluster;
              const clusterW = res.canvas.width * HALF_W;
              const rows: Rows | undefined = res.rows;
              const clusterH = rows ? rows.height : res.canvas.height * HALF_H;
              const py = (half: number) => (rows ? rows.y(half) : half * HALF_H);
              return (
                <div key={cIdx} style={{ position: 'absolute', left: `${offsetX}px`, top: `${offsetY}px`, width: `${clusterW}px`, height: `${clusterH}px` }}>
                  {/* Connectors: relatives-tree gives them in the same half-unit grid as the nodes */}
                  <svg
                    width={clusterW}
                    height={clusterH}
                    style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 1 }}
                  >
                    {res.connectors.map(([x1, y1, x2, y2]: number[], idx: number) => (
                      <line
                        key={idx}
                        x1={x1 * HALF_W}
                        y1={py(y1)}
                        x2={x2 * HALF_W}
                        y2={py(y2)}
                        stroke="var(--line)"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    ))}
                  </svg>

                  {/* Nodes */}
                  {res.nodes.map((node: any) => {
                    const customData = nodeDataMap.get(node.id);
                    if (!customData) return null;

                    const isRoot = node.id === activeRoot;

                    return (
                      <div
                        key={node.id}
                        className="tree-node"
                        data-node-id={node.id}
                        onClick={() => setSelectedId(node.id)}
                        style={{
                          position: 'absolute',
                          left: `${node.left * HALF_W}px`,
                          top: `${rows ? rows.top(node.top) : node.top * HALF_H}px`,
                          width: `${NODE_WIDTH}px`,
                          height: `${NODE_HEIGHT}px`,
                          zIndex: 2,
                          cursor: 'pointer',
                        }}
                        title="Kliknij, aby zobaczyć, edytować lub dodać krewnych"
                      >
                        <PersonNode data={{ ...customData, isRoot, isSelected: node.id === selectedId }} height={NODE_HEIGHT} photo={photos[node.id]} />
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {allNodes === null && !error && <div className="tree-loading">Wczytywanie drzewa…</div>}
      {allNodes !== null && allNodes.length === 0 && selectedId === undefined && (
        <div className="tree-empty">
          <h2>Drzewo jest jeszcze puste</h2>
          {store.readOnly ? (
            <p>Gdy ktoś doda pierwsze osoby, pojawią się tutaj.</p>
          ) : (
            <>
              <p>Zacznij od siebie, a potem dodawaj rodziców, dzieci i rodzeństwo, klikając na portret.</p>
              <button onClick={() => setSelectedId(null)}>+ Dodaj pierwszą osobę</button>
            </>
          )}
        </div>
      )}
      <ZoomControls
        zoom={zoom}
        onZoomIn={() => setZoom(z => Math.min(MAX_ZOOM, Math.round((z + 0.1) * 100) / 100))}
        onZoomOut={() => setZoom(z => Math.max(MIN_ZOOM, Math.round((z - 0.1) * 100) / 100))}
        onFit={fitToScreen}
      />
      {error && <div className="tree-toast" role="alert" onClick={() => setError(null)}>{error}</div>}

      {selectedId !== undefined && allNodes && (
        <PersonPanel
          personId={selectedId}
          nodes={allNodes}
          photos={photos}
          store={store}
          onSelect={id => setSelectedId(id === null ? undefined : id)}
          onFocus={id => setRootId(id)}
          onError={setError}
        />
      )}
    </div>
  );
}
