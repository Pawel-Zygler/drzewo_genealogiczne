import { useEffect, useMemo, useRef, useState } from 'react';
import type { TreeStore } from '../data/store';
import { useTree } from '../data/useTree';
import { TOWNS, distanceKm, fold, hasPoint, hasRoute, project, routeOf } from '../data/places';
import { viewerId } from '../data/kinship';
import { buildJourney, fit, kindLabel, momentAt, timeOfArrival, type Box } from '../data/journey';
import { avatarUrl } from './PersonNode';
import PersonPanel from './PersonPanel';
import StoreBadge from './StoreBadge';
import Icon from './Icon';

type Country = { name: string; d: string; box: [number, number, number, number]; at: [number, number]; home?: boolean };

const reducedMotion = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const km = (n: number) => `${Math.round(n / 10) * 10}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

type Rect = { x: number; y: number; w: number; h: number };
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Version 5: the places a person lived in, with a dot travelling the road between them. */
export default function MapView({ store }: { store: TreeStore }) {
  const { nodes, byId, photos, error, setError } = useTree(store);
  const [personId, setPersonId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [countries, setCountries] = useState<Country[] | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  /** Set while the viewer moves the map by hand; null = the camera follows the trip. */
  const [manual, setManual] = useState<Box | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    import('../data/mapa.json').then(m => live && setCountries((m.default as { countries: Country[] }).countries));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // People with a road to show come first; "Ty" is the default when they have one.
  const people = useMemo(() => {
    const list = [...(nodes || [])].sort((a, b) => a.label.localeCompare(b.label, 'pl'));
    return [...list.filter(hasRoute), ...list.filter(p => !hasRoute(p))];
  }, [nodes]);
  const me = useMemo(() => viewerId(nodes || []), [nodes]);
  const person =
    (personId && byId.get(personId)) ||
    people.find(p => p.id === me && hasRoute(p)) ||
    people.find(hasRoute) ||
    people.find(p => p.id === me) ||
    people[0] ||
    null;

  const steps = useMemo(() => (person ? routeOf(person) : []), [person]);
  const routeKey = JSON.stringify(steps);
  const journey = useMemo(() => buildJourney(steps), [routeKey]);
  const pts = journey.points;
  // Place i of the list -> its point on the map (-1 when it has no coordinates). Matched by position, not by
  // object: the steps are rebuilt whenever the tree is fetched again, while the journey is kept for the same road.
  const pointOf = useMemo(() => {
    let k = 0;
    return steps.map(s => (hasPoint(s.place) ? k++ : -1));
  }, [steps]);

  // A new person or a changed road starts the trip from the beginning.
  useEffect(() => {
    setManual(null);
    if (reducedMotion() || journey.duration === 0) {
      setT(journey.duration);
      setPlaying(false);
    } else {
      setT(0);
      setPlaying(true);
    }
  }, [person?.id, routeKey]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setT(prev => {
        const next = prev + dt;
        if (next >= journey.duration) {
          setPlaying(false);
          return journey.duration;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, journey]);

  const moment = momentAt(journey, t);
  const box = manual ?? moment.box;
  // The list of places covers part of the map (left on a wide screen, bottom on a phone): keep the road clear of it.
  const phone = size.w <= 640;
  const padLeft = !phone && steps.length ? 264 : 0;
  const padBottom = phone && steps.length ? 84 : 0;
  const fitted = fit(box, Math.max(1, size.w - padLeft), Math.max(1, size.h - padBottom));
  const k = fitted.k;
  const dx = fitted.dx + padLeft;
  const dy = fitted.dy;
  const sx = (x: number) => x * k + dx;
  const sy = (y: number) => y * k + dy;

  const play = () => {
    setManual(null);
    if (t >= journey.duration) setT(0);
    setPlaying(true);
  };
  const restart = () => {
    setManual(null);
    setT(0);
    setPlaying(journey.duration > 0);
  };
  const jumpTo = (index: number) => {
    setManual(null);
    setPlaying(false);
    setT(index >= pts.length - 1 ? journey.duration : timeOfArrival(journey, index));
  };
  const zoomBy = (f: number) => {
    setPlaying(false);
    setManual({ ...box, w: Math.min(360, Math.max(0.15, box.w * f)), h: Math.min(360, Math.max(0.15, box.h * f)) });
  };

  const drag = useRef<{ x: number; y: number; box: Box; k: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, box, k, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.moved && Math.hypot(mx, my) < 4) return;
    d.moved = true;
    setPlaying(false);
    setManual({ ...d.box, cx: d.box.cx - mx / d.k, cy: d.box.cy - my / d.k });
  };
  const onPointerUp = () => (drag.current = null);

  const land = useMemo(
    () =>
      (countries || []).map((c, i) => <path key={i} d={c.d} className={c.home ? 'home' : undefined} vectorEffect="non-scaling-stroke" />),
    [countries],
  );

  // The same town visited twice is one mark with both numbers.
  const marks = useMemo(() => {
    const out: { x: number; y: number; name: string; indexes: number[] }[] = [];
    pts.forEach(p => {
      const same = out.find(m => Math.abs(m.x - p.x) < 0.005 && Math.abs(m.y - p.y) < 0.005);
      if (same) same.indexes.push(p.index);
      else out.push({ x: p.x, y: p.y, name: p.step.place.name, indexes: [p.index] });
    });
    return out;
  }, [pts]);

  // Names that would sit on top of each other are left out; the place just reached goes first.
  const labels = useMemo(() => {
    const order = [...marks].sort((a, b) => rank(b) - rank(a));
    function rank(m: (typeof marks)[number]) {
      const here = moment.heading ?? moment.reached;
      if (m.indexes.includes(here)) return 4;
      if (m.indexes.includes(moment.reached)) return 3;
      if (m.indexes.includes(pts.length - 1)) return 2;
      return m.indexes.includes(0) ? 1 : 0;
    }
    const taken: Rect[] = marks.map(m => ({ x: sx(m.x) - 8, y: sy(m.y) - 8, w: 16, h: 16 }));
    // Standing still, the portrait above the dot also takes room.
    const face: Rect | null = moment.heading === null ? { x: sx(moment.at.x) - 25, y: sy(moment.at.y) - 66, w: 50, h: 60 } : null;
    const placed: { m: (typeof marks)[number]; x: number; y: number; anchor: 'start' | 'end' | 'middle'; rect: Rect }[] = [];
    for (const m of order) {
      const text = `${m.indexes.map(i => i + 1).join(', ')}. ${m.name}`;
      const w = text.length * 7.6 + 8;
      const x = sx(m.x);
      const y = sy(m.y);
      const tries = [
        { rect: { x: x + 12, y: y - 10, w, h: 20 }, x: x + 13, y: y + 5, anchor: 'start' as const },
        { rect: { x: x - 12 - w, y: y - 10, w, h: 20 }, x: x - 13, y: y + 5, anchor: 'end' as const },
        { rect: { x: x - w / 2, y: y + 11, w, h: 20 }, x, y: y + 26, anchor: 'middle' as const },
        { rect: { x: x - w / 2, y: y - 31, w, h: 20 }, x, y: y - 15, anchor: 'middle' as const },
      ];
      const own = taken[marks.indexOf(m)];
      const free = (c: Rect) => c.x > 2 && c.x + c.w < size.w - 2 && !(face && overlaps(face, c)) && !taken.some(r => r !== own && overlaps(r, c));
      const ok = tries.find(c => free(c.rect));
      if (!ok) continue;
      taken.push(ok.rect);
      placed.push({ m, x: ok.x, y: ok.y, anchor: ok.anchor, rect: ok.rect });
    }
    return placed;
  }, [marks, k, dx, dy, size.w, moment.reached, moment.heading]);

  const routeNames = new Set(marks.map(m => fold(m.name)));
  const towns = TOWNS.filter(tw => tw.size <= (k > 150 ? 3 : k > 60 ? 2 : k > 14 ? 1 : 0) && !routeNames.has(fold(tw.name)))
    .map(tw => ({ ...tw, ...project(tw.lon, tw.lat) }))
    .filter(tw => sx(tw.x) > 0 && sx(tw.x) < size.w && sy(tw.y) > 0 && sy(tw.y) < size.h)
    .filter(tw => !marks.some(m => Math.hypot(sx(m.x) - sx(tw.x), sy(m.y) - sy(tw.y)) < 46))
    .map(tw => ({ ...tw, rect: { x: sx(tw.x) - 4, y: sy(tw.y) - 9, w: tw.name.length * 7 + 14, h: 18 } }))
    // Orientation only: a town never sits under the name of a place on the road.
    .filter(tw => !labels.some(l => overlaps(l.rect, tw.rect)));
  const busy: Rect[] = [...labels.map(l => l.rect), ...towns.map(tw => tw.rect)];

  const line = (list: { x: number; y: number }[]) => list.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join('');
  const travelled = pts.length ? [...pts.slice(0, moment.reached + 1), moment.at] : [];
  const totalKm = pts.slice(1).reduce((sum, p, i) => sum + distanceKm(pts[i].step.place, p.step.place), 0);

  const status = !person
    ? ''
    : !pts.length
      ? `${person.label}: brak miejsc na mapie`
      : moment.heading !== null
        ? `W drodze: ${pts[moment.reached].step.place.name} → ${pts[moment.heading].step.place.name}`
        : `${cap(kindLabel(pts[moment.reached].step.kind, person.deceased))}: ${pts[moment.reached].step.place.name}`;

  const dotX = sx(moment.at.x);
  const dotY = sy(moment.at.y);

  return (
    <div className="alt-view map-view">
      <div className="alt-toolbar">
        <p className="row-hint">Wybierz osobę i obejrzyj jej drogę</p>
        <label className="alt-field">
          <span>Osoba:</span>
          <select value={person?.id || ''} onChange={e => setPersonId(e.target.value)} aria-label="Osoba">
            {people.map(p => (
              <option key={p.id} value={p.id}>{p.label}{hasRoute(p) ? '' : ' (brak miejsc)'}</option>
            ))}
          </select>
        </label>
        {journey.duration > 0 && (
          <>
            {playing ? <button onClick={() => setPlaying(false)}>Pauza</button> : <button onClick={play}>Odtwórz</button>}
            <button onClick={restart}>Od początku</button>
          </>
        )}
        {person && !store.readOnly && (
          <button className="alt-add" onClick={() => setEditing(true)}><Icon name="edit" /> Edytuj miejsca</button>
        )}
        <StoreBadge store={store} />
      </div>

      <div className="map-stage" ref={stageRef}>
        <svg
          className="map-svg"
          width={size.w}
          height={size.h}
          role="img"
          aria-label={person ? `Mapa miejsc zamieszkania: ${person.label}` : 'Mapa'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={e => zoomBy(e.deltaY > 0 ? 1.2 : 1 / 1.2)}
        >
          <g className="map-land" transform={`translate(${dx} ${dy}) scale(${k})`}>{land}</g>

          <g className="map-countries">
            {(countries || []).map((c, i) => {
              const wide = (c.box[2] - c.box[0]) * k;
              const x = sx(c.at[0]);
              const y = sy(c.at[1]);
              if (!c.name || wide < 110 || wide > size.w * 4 || x < 30 || x > size.w - 30 || y < 16 || y > size.h - 10) return null;
              const w = c.name.length * 10.5;
              if (busy.some(r => overlaps(r, { x: x - w / 2, y: y - 13, w, h: 18 }))) return null;
              return <text key={i} x={x} y={y} textAnchor="middle">{c.name}</text>;
            })}
          </g>

          <g className="map-towns">
            {towns.map(tw => (
              <g key={tw.name} transform={`translate(${sx(tw.x)} ${sy(tw.y)})`}>
                <circle r="2.2" />
                <text x="6" y="4">{tw.name}</text>
              </g>
            ))}
          </g>

          {pts.length > 1 && <path className="map-road" d={line(pts)} />}
          {travelled.length > 1 && <path className="map-trail" d={line(travelled)} />}

          {marks.map(m => {
            const seen = m.indexes.some(i => i <= moment.reached);
            const here = moment.heading === null && m.indexes.includes(moment.reached);
            return <circle key={m.indexes[0]} className={`map-mark${seen ? ' seen' : ''}${here ? ' here' : ''}`} cx={sx(m.x)} cy={sy(m.y)} r={here ? 7 : 5.5} />;
          })}
          {labels.map(({ m, x, y, anchor }) => (
            <text key={m.indexes[0]} className={`map-label${m.indexes.some(i => i <= moment.reached) ? ' seen' : ''}`} x={x} y={y} textAnchor={anchor}>
              <tspan className="num">{m.indexes.map(i => i + 1).join(', ')}.</tspan> {m.name}
            </text>
          ))}

          {person && pts.length > 0 && (
            <g className={`map-traveller${playing ? ' moving' : ''}`} transform={`translate(${dotX} ${dotY})`} data-testid="podroznik">
              <circle className="pulse" r="11" />
              <circle className="dot" r="5" />
              <line y1="-6" y2="-18" />
              <clipPath id="map-face"><circle cy="-40" r="21" /></clipPath>
              <circle className="ring" cy="-40" r="23" />
              <image href={photos[person.id] || avatarUrl(person)} x="-21" y="-61" width="42" height="42" clipPath="url(#map-face)" preserveAspectRatio="xMidYMid slice" />
            </g>
          )}
        </svg>

        <div className="map-zoom">
          <button onClick={() => zoomBy(1.4)} aria-label="Pomniejsz mapę">−</button>
          <button onClick={() => zoomBy(1 / 1.4)} aria-label="Powiększ mapę">+</button>
          <button onClick={() => { setPlaying(false); setManual(journey.overview); }}>Cała trasa</button>
        </div>

        {person && steps.length > 0 && (
          <aside className="map-steps" aria-label="Kolejne miejsca">
            <h2>{person.label}</h2>
            <p className="map-sum">
              {steps.length} {steps.length === 1 ? 'miejsce' : steps.length < 5 ? 'miejsca' : 'miejsc'}
              {totalKm > 0 ? ` · około ${km(totalKm)} km` : ''}
            </p>
            <ol>
              {steps.map((s, i) => {
                const index = pointOf[i];
                const cls = index < 0 ? 'off' : index === moment.reached && moment.heading === null ? 'here' : index <= moment.reached ? 'seen' : '';
                return (
                  <li key={i} className={cls} aria-current={cls === 'here' ? 'step' : undefined}>
                    <button disabled={index < 0} onClick={() => jumpTo(index)} title={index < 0 ? 'Tego miejsca nie ma na mapie' : 'Pokaż to miejsce'}>
                      <b>{i + 1}</b>
                      <span>{s.place.name}</span>
                      <small>{index < 0 ? 'brak na mapie' : kindLabel(s.kind, person.deceased)}</small>
                    </button>
                  </li>
                );
              })}
            </ol>
          </aside>
        )}

        {person && !pts.length && nodes && (
          <div className="map-empty">
            <h2>{person.label} nie ma jeszcze miejsc na mapie</h2>
            <p>Wpisz miejsce urodzenia, kolejne przystanki i obecne miejsce zamieszkania, a pokażę tę drogę na mapie.</p>
            {!store.readOnly && <button onClick={() => setEditing(true)}>Wpisz miejsca</button>}
          </div>
        )}

        <p className="map-status" role="status">{status}</p>
      </div>

      {nodes === null && !error && <div className="tree-loading">Wczytywanie drzewa…</div>}
      {error && <div className="tree-toast" role="alert" onClick={() => setError(null)}>{error}</div>}
      {editing && person && nodes && (
        <PersonPanel
          personId={person.id}
          nodes={nodes}
          photos={photos}
          store={store}
          startInEdit
          canFocus={false}
          onSelect={id => (id === null ? setEditing(false) : setPersonId(id))}
          onFocus={id => setPersonId(id)}
          onError={setError}
        />
      )}
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toLocaleUpperCase('pl') + s.slice(1);
