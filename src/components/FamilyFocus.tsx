import { maidenLine } from '../data/names';
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { TreeStore } from '../data/store';
import type { Person, RelKind } from '../data/treeOps';
import { lifeSpan, useTree } from '../data/useTree';
import { familyOf, kinPath, kinWord, viewerId } from '../data/kinship';
import PersonPanel from './PersonPanel';
import { avatarUrl, faceOf } from './PersonNode';
import StoreBadge from './StoreBadge';
import Icon from './Icon';
import Hourglass from './Hourglass';

// Version 4: one person at a time, with their closest family sewn around them.
// Click a relative to move to them; the side column shows how they are related
// to the viewer ("Ty").

type Move = RelKind | 'jump';
const LS_FOCUS = 'drzewo.wokol';

function readSaved(): string | null {
  try {
    return localStorage.getItem(LS_FOCUS);
  } catch {
    return null;
  }
}

export default function FamilyFocus({ store }: { store: TreeStore }) {
  const { nodes, byId, photos, error, setError } = useTree(store);
  const [focusId, setFocusId] = useState<string | null>(readSaved);
  const [move, setMove] = useState<Move>('jump');
  const [trail, setTrail] = useState<string[]>([]);
  const [panelId, setPanelId] = useState<string | null | undefined>(undefined);
  // "Najbliżsi" (the family around one person) or "Klepsydra" (ancestors up, descendants down).
  const [shape, setShape] = useState<'near' | 'hourglass'>(() => {
    try {
      return localStorage.getItem('drzewo.wokol.ksztalt') === 'hourglass' ? 'hourglass' : 'near';
    } catch {
      return 'near';
    }
  });
  const [depth, setDepth] = useState({ up: 2, down: 2 });
  const chooseShape = (s: 'near' | 'hourglass') => {
    setShape(s);
    try {
      localStorage.setItem('drzewo.wokol.ksztalt', s);
    } catch {}
  };

  const me = useMemo(() => (nodes ? viewerId(nodes) : null), [nodes]);
  const activeId = focusId && byId.has(focusId) ? focusId : me;
  const person = activeId ? byId.get(activeId) : undefined;
  const fam = useMemo(() => (person ? familyOf(person, byId) : null), [person, byId]);
  const path = useMemo(() => (me && activeId ? kinPath(byId, me, activeId) : null), [byId, me, activeId]);

  const go = (id: string, how: Move) => {
    if (id === activeId) return;
    setMove(how);
    setFocusId(id);
    if (activeId) setTrail(t => [activeId, ...t.filter(x => x !== activeId && x !== id)].slice(0, 6));
    try {
      localStorage.setItem(LS_FOCUS, id);
    } catch {}
  };

  const stageRef = useRef<HTMLDivElement>(null);
  const stitches = useStitches(stageRef, `${activeId}|${nodes?.length}|${Object.keys(photos).length}`);

  const photo = (p: Person) => photos[p.id] || avatarUrl(p);
  const name = (p: Person) => (p.deceased && !p.label.includes('†') ? `${p.label} †` : p.label);

  // With more than one spouse, children are grouped by their other parent.
  const childGroups = useMemo(() => {
    if (!fam) return [];
    if (fam.spouses.length < 2) return [{ with: null as Person | null, kids: fam.children }];
    const groups = fam.spouses.map(s => ({ with: s as Person | null, kids: fam.children.filter(c => c.parents.some(r => r.id === s.id)) }));
    const rest = fam.children.filter(c => !groups.some(g => g.kids.includes(c)));
    return [...groups, { with: null, kids: rest }].filter(g => g.kids.length);
  }, [fam]);

  const relCard = (p: Person, kind: RelKind) => (
    <button
      key={p.id}
      className={`ff-card${p.deceased ? ' gone' : ''}`}
      data-ff={kind}
      onClick={() => go(p.id, kind)}
      aria-label={`${kinWord(kind, p.gender)}: ${p.label}. Przejdź do tej osoby`}
    >
      {faceOf(p, photos) && <img src={faceOf(p, photos)!} alt="" />}
      <span className="ff-card-text">
        <span className="ff-name">{name(p)}</span>
        {maidenLine(p) && <span className="ff-maiden">{maidenLine(p)}</span>}
        <span className="ff-meta">{lifeSpan(p) || p.role || kinWord(kind, p.gender)}</span>
      </span>
    </button>
  );

  return (
    <div className="alt-view ff">
      <div className="alt-toolbar ff-toolbar">
        {nodes && <Search people={nodes} onPick={id => go(id, 'jump')} />}
        <span className="alt-seg" role="group" aria-label="Układ">
          <button className={shape === 'near' ? 'on' : ''} aria-pressed={shape === 'near'} onClick={() => chooseShape('near')}>Najbliżsi</button>
          <button className={shape === 'hourglass' ? 'on' : ''} aria-pressed={shape === 'hourglass'} onClick={() => chooseShape('hourglass')}>Klepsydra</button>
        </span>
        {!store.readOnly && (
          <button className="ff-add" onClick={() => setPanelId(null)}><Icon name="plus" /> Dodaj osobę</button>
        )}
        <StoreBadge store={store} />
      </div>

      <div className="ff-body">
        {nodes === null && !error && <div className="tree-loading">Wczytywanie drzewa…</div>}
        {nodes?.length === 0 && (
          <p className="ff-alone">
            Drzewo jest puste.{!store.readOnly && ' Kliknij „Dodaj osobę”, aby zacząć.'}
          </p>
        )}
        {person && shape === 'hourglass' && (
          <Hourglass
            person={person}
            byId={byId}
            photos={photos}
            up={depth.up}
            down={depth.down}
            onGo={id => go(id, 'jump')}
            onOpen={id => setPanelId(id)}
            onMore={dir => setDepth(d => ({ ...d, [dir]: Math.min(5, d[dir] + 1) }))}
          />
        )}
        {person && fam && shape === 'near' && (
          <>
            <div className={`ff-stage from-${move}`} ref={stageRef} key={person.id}>
              <svg className="ff-thread" aria-hidden="true">
                <path d={stitches} />
              </svg>

              {fam.parents.length > 0 && (
                <section className="ff-band ff-parents" aria-label="Rodzice">
                  <h3>Rodzice</h3>
                  <div className="ff-row">{fam.parents.map(p => relCard(p, 'parent'))}</div>
                </section>
              )}

              <div className="ff-middle">
                <section className="ff-band ff-siblings" aria-label="Rodzeństwo">
                  {fam.siblings.length > 0 && <h3>Rodzeństwo</h3>}
                  <div className="ff-col">{fam.siblings.map(p => relCard(p, 'sibling'))}</div>
                </section>

                <article className={`ff-focus${person.deceased ? ' gone' : ''}`} data-ff="focus">
                    <img src={photo(person)} alt="" />
                    <h2>{name(person)}</h2>
                    {maidenLine(person) && <p className="ff-maiden">{maidenLine(person)}</p>}
                    {person.role && <p className="ff-role">{person.role}</p>}
                    {lifeSpan(person) && <p className="ff-dates">{lifeSpan(person)}</p>}
                    {person.notes && <p className="ff-notes">{person.notes}</p>}
                    <button className="ff-edit" onClick={() => setPanelId(person.id)}>
                      {store.readOnly ? 'Pokaż szczegóły' : 'Edytuj lub dodaj krewnych'}
                    </button>
                  </article>
                  {fam.spouses.length > 0 && (
                    <section className="ff-band ff-spouses" aria-label="Małżonkowie" data-ff="spouse-band">
                      <h3>{fam.spouses.length > 1 ? 'Małżonkowie' : kinWord('spouse', fam.spouses[0].gender) === 'żona' ? 'Żona' : kinWord('spouse', fam.spouses[0].gender) === 'mąż' ? 'Mąż' : 'Małżonek'}</h3>
                      <div className="ff-col">{fam.spouses.map(p => relCard(p, 'spouse'))}</div>
                    </section>
                  )}
              </div>

              {fam.children.length > 0 && (
                <section className="ff-band ff-children" aria-label="Dzieci" data-ff="children-band">
                  <h3>Dzieci</h3>
                  <div className="ff-row">
                    {childGroups.map((g, i) => (
                      <div className="ff-group" key={g.with?.id ?? `rest${i}`}>
                        <div className="ff-group-cards">{g.kids.map(p => relCard(p, 'child'))}</div>
                        {childGroups.length > 1 && <span className="ff-group-label">{g.with ? `z: ${g.with.label}` : 'drugi rodzic nieznany'}</span>}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {fam.parents.length + fam.spouses.length + fam.siblings.length + fam.children.length === 0 && (
                <p className="ff-alone">
                  Ta osoba nie ma jeszcze w drzewie żadnych krewnych.
                  {!store.readOnly && ' Kliknij „Edytuj lub dodaj krewnych”, aby ich dopisać.'}
                </p>
              )}
            </div>

            {!(path && path.length === 0 && !trail.some(id => byId.has(id) && id !== person.id)) && (
            <aside className="ff-aside">
              <h3>Jak jesteśmy spokrewnieni</h3>
              {path === null ? (
                <p className="ff-muted">Tej osoby nie łączy z Tobą żadna zapisana relacja.</p>
              ) : path.length === 0 ? (
                <p className="ff-muted">To Ty. Wybierz kogoś z rodziny, aby zobaczyć, jak jesteście spokrewnieni.</p>
              ) : (
                <ol className="ff-path">
                  <li>
                    <button onClick={() => me && go(me, 'jump')}>{byId.get(me!)!.label}</button>
                  </li>
                  {path.map((s, i) => (
                    <li key={s.person.id} className={i === path.length - 1 ? 'here' : ''}>
                      <span className="ff-kin">{kinWord(s.kind, s.person.gender)}</span>
                      {i === path.length - 1 ? (
                        <strong>{s.person.label}</strong>
                      ) : (
                        <button onClick={() => go(s.person.id, 'jump')}>{s.person.label}</button>
                      )}
                    </li>
                  ))}
                </ol>
              )}

              {trail.filter(id => byId.has(id)).length > 0 && (
                <>
                  <h3>Ostatnio oglądani</h3>
                  <ul className="ff-trail">
                    {trail.filter(id => byId.has(id)).map(id => (
                      <li key={id}>
                        <button onClick={() => go(id, 'jump')}>{byId.get(id)!.label}</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </aside>
            )}
          </>
        )}
        {error && <div className="tree-toast" role="alert" onClick={() => setError(null)}>{error}</div>}
      </div>

      {panelId !== undefined && nodes && (
        <PersonPanel
          personId={panelId}
          nodes={nodes}
          photos={photos}
          store={store}
          onSelect={id => setPanelId(id === null ? undefined : id)}
          onFocus={id => go(id, 'jump')}
          canFocus={panelId !== activeId}
          onError={setError}
        />
      )}
    </div>
  );
}

/** Find a person by name: type, then pick from the list or press Enter. */
function Search({ people, onPick }: { people: Person[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const norm = (s: string) => s.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
  const hits = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return [];
    return people.filter(p => norm(`${p.label} ${p.role || ''}`).includes(n)).slice(0, 8);
  }, [q, people]);
  const pick = (id: string) => {
    onPick(id);
    setQ('');
    setOpen(false);
  };
  return (
    <div className="ff-search">
      <input
        type="search"
        placeholder="Znajdź osobę"
        aria-label="Znajdź osobę w drzewie"
        value={q}
        onChange={e => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={e => {
          if (e.key === 'Enter' && hits[0]) pick(hits[0].id);
          if (e.key === 'Escape') setOpen(false);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && q.trim() && (
        <ul className="ff-hits" role="listbox">
          {hits.length === 0 ? (
            <li className="ff-muted">Nikt w drzewie nie pasuje do „{q.trim()}”.</li>
          ) : (
            hits.map(p => (
              <li key={p.id}>
                <button onMouseDown={e => e.preventDefault()} onClick={() => pick(p.id)}>
                  {p.label}
                  {p.role && <span>{p.role}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/**
 * The red "thread" between cards, measured from the rendered layout so it
 * follows the cards on any screen width.
 */
function useStitches(stageRef: RefObject<HTMLDivElement | null>, key: string) {
  const [d, setD] = useState('');

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const draw = () => {
      const base = stage.getBoundingClientRect();
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { l: r.left - base.left, r: r.right - base.left, t: r.top - base.top, b: r.bottom - base.top, cx: r.left + r.width / 2 - base.left, cy: r.top + r.height / 2 - base.top };
      };
      const all = (role: string) => [...stage.querySelectorAll(`[data-ff="${role}"]`)].map(box);
      const [focus] = all('focus');
      if (!focus) return setD('');
      const out: string[] = [];

      const parents = all('parent');
      let parentBus: number | null = null;
      if (parents.length) {
        const bottom = Math.max(...parents.map(p => p.b));
        parentBus = bottom + (focus.t - bottom) / 2;
        for (const p of parents) out.push(`M ${p.cx} ${p.b} V ${parentBus} H ${focus.cx}`);
        out.push(`M ${focus.cx} ${parentBus} V ${focus.t}`);
      }

      // Siblings drawn only when they sit in a column beside the person.
      const sibs = all('sibling').filter(s => s.r <= focus.l);
      if (sibs.length) {
        const rail = Math.max(...sibs.map(s => s.r)) + 14;
        const top = parentBus ?? Math.min(...sibs.map(s => s.cy));
        if (parentBus !== null) out.push(`M ${rail} ${parentBus} H ${focus.cx}`);
        out.push(`M ${rail} ${top} V ${Math.max(...sibs.map(s => s.cy))}`);
        for (const s of sibs) out.push(`M ${rail} ${s.cy} H ${s.r}`);
      }

      const spouses = all('spouse');
      const beside = spouses.filter(s => s.l >= focus.r - 1);
      const linkY = (s: { cy: number }) => Math.min(Math.max(s.cy, focus.t + 24), focus.b - 24);
      for (const s of beside) out.push(`M ${focus.r} ${linkY(s)} H ${s.l}`);
      const below = spouses.filter(s => s.l < focus.r - 1);
      const [spouseBand] = all('spouse-band');
      if (below.length) out.push(`M ${focus.cx} ${focus.b} V ${spouseBand ? spouseBand.t : Math.min(...below.map(s => s.t))}`);

      // Children hang from the line between the couple, or below the lowest card.
      const kids = all('child');
      const [kidsBand] = all('children-band');
      const coupleB = Math.max(focus.b, ...spouses.map(s => s.b));
      if (kids.length) {
        const top = kidsBand ? kidsBand.t : Math.min(...kids.map(k => k.t));
        const startX = beside.length ? (focus.r + beside[0].l) / 2 : focus.cx;
        const startY = beside.length ? linkY(beside[0]) : coupleB;
        const bus = coupleB + (top - coupleB) / 2;
        // On narrow screens the children wrap into a grid: one thread to the group is clearer.
        const narrow = base.width < 700 || new Set(kids.map(k => Math.round(k.t))).size > 1;
        if (narrow) out.push(`M ${startX} ${startY} V ${top}`);
        else {
          out.push(`M ${startX} ${startY} V ${bus}`);
          for (const k of kids) out.push(`M ${startX} ${bus} H ${k.cx} V ${k.t}`);
        }
      }
      setD(out.join(' '));
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(stage);
    document.fonts?.ready.then(draw);
    return () => ro.disconnect();
  }, [stageRef, key]);

  return d;
}
