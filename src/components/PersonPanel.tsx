import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MONTH_NAMES, dateParts, daysIn, formatDate, joinDate, parseDate } from '../data/dates';
import { joinName, splitName, suggestSurname } from '../data/names';
import { quickPerson, relationWord, searchRelatives } from '../data/personSearch';
import {
  addPerson,
  addRelation,
  canLink,
  deletePerson,
  LinkError,
  removeRelation,
  updatePerson,
  setMarriage,
  marriageOf,
  MAX_PARENTS,
  type Person,
  type PersonFields,
  type RelKind,
} from '../data/treeOps';
import type { Photos, TreeStore } from '../data/store';
import { avatarUrl } from './PersonNode';
import Icon from './Icon';
import PlaceField from './PlaceField';
import { cleanPlace, cleanStops, hasPoint, locate, routeOf, type Place } from '../data/places';
import { kindLabel } from '../data/journey';

type Props = {
  /** null = adding a brand new, unconnected person */
  personId: string | null;
  nodes: Person[];
  photos: Photos;
  store: TreeStore;
  onSelect: (id: string | null) => void;
  onFocus: (id: string) => void;
  /** Hide "Pokaż drzewo tej osoby" when the view already centres on this person. */
  canFocus?: boolean;
  /** Open straight in the edit form (used by the map to fill in places). */
  startInEdit?: boolean;
  onError: (msg: string) => void;
};

const KIND_LABEL: Record<RelKind, string> = {
  parent: 'rodzica',
  spouse: 'małżonka / partnera',
  child: 'dziecko',
  sibling: 'rodzeństwo',
};

const GROUPS: { key: 'parents' | 'spouses' | 'siblings' | 'children'; title: string; kind: RelKind }[] = [
  { key: 'parents', title: 'Rodzice', kind: 'parent' },
  { key: 'spouses', title: 'Małżonkowie', kind: 'spouse' },
  { key: 'siblings', title: 'Rodzeństwo', kind: 'sibling' },
  { key: 'children', title: 'Dzieci', kind: 'child' },
];

/** The last thing removed from the panel, kept for a few seconds so it can be put back. */
type Undo = { text: string; restore: () => Promise<void> };

export default function PersonPanel({ personId, nodes, photos, store, onSelect, onFocus, onError, canFocus = true, startInEdit = false }: Props) {
  const person = personId ? nodes.find(n => n.id === personId) || null : null;
  const readOnly = !!store.readOnly;
  const [mode, setMode] = useState<'view' | 'edit' | { add: RelKind }>(personId && !startInEdit ? 'view' : 'edit');
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Opening the form from "+ data ślubu" scrolls it to the weddings.
  const [jumpTo, setJumpTo] = useState<'weddings' | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Unlinking and removing a photo are tucked away (they used to sit right under the name) and can be undone.
  const [unlinking, setUnlinking] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  useEffect(() => {
    setMode(personId && !startInEdit ? 'view' : 'edit');
    setJumpTo(null);
    setConfirmDelete(false);
    setUnlinking(false);
  }, [personId, startInEdit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onSelect(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSelect]);

  // The person was deleted by someone else while the panel was open.
  if (personId && !person) return null;

  const byId = new Map(nodes.map(n => [n.id, n]));

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      console.error(e);
      if (e instanceof LinkError) return onError(e.message);
      onError(e?.code === 'permission-denied' || e?.code === 'invalid_argument' ? 'Nie masz uprawnień do edycji tego drzewa.' : 'Nie udało się zapisać zmian. Spróbuj ponownie.');
    } finally {
      setBusy(false);
    }
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file || !person) return;
    try {
      const dataUrl = await resizeImage(file, 240);
      await run(() => store.setPhoto(person.id, dataUrl));
    } catch {
      onError('Nie udało się wczytać zdjęcia.');
    }
  };

  return (
    <aside className="person-panel" aria-label="Szczegóły osoby">
      <div className="panel-close-bar">
        <button className="panel-close" onClick={() => onSelect(null)} aria-label="Zamknij">×</button>
      </div>

      {person ? (
        <div className="panel-head">
          <button
            className="panel-avatar"
            onClick={() => fileRef.current?.click()}
            title={readOnly ? person.label : 'Kliknij, aby zmienić zdjęcie'}
            disabled={busy || readOnly}
          >
            <img src={photos[person.id] || avatarUrl(person)} alt={person.label} />
            {!readOnly && <span>Zmień zdjęcie</span>}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          <div>
            <h2>{person.label}</h2>
            {person.maidenName && <div className="maiden">z domu {person.maidenName}</div>}
            {person.role && <div className="muted">{person.role}</div>}
            {lifeLine(person) && <div className="muted life-line">{lifeLine(person)}</div>}
            {person.burial && <div className="muted burial-line">{person.gender === 'male' ? 'Pochowany' : 'Pochowana'}: {person.burial}</div>}
            {photos[person.id] && !readOnly && mode === 'edit' && (
              <button
                className="link-btn danger-text"
                onClick={() => {
                  const before = photos[person.id];
                  run(async () => {
                    await store.setPhoto(person.id, null);
                    setUndo({ text: 'Usunięto zdjęcie.', restore: () => store.setPhoto(person.id, before) });
                  });
                }}
              >
                Usuń zdjęcie
              </button>
            )}
          </div>
        </div>
      ) : (
        <h2 style={{ marginTop: 0 }}>Nowa osoba</h2>
      )}

      {undo && (
        <div className="panel-undo" role="status">
          <span>{undo.text}</span>
          <button className="link-btn" disabled={busy} onClick={() => { const u = undo; setUndo(null); run(u.restore); }}>
            Cofnij
          </button>
        </div>
      )}

      {mode === 'edit' && (
        <PersonForm
          initial={person || undefined}
          submitLabel={person ? 'Zapisz' : 'Dodaj osobę'}
          busy={busy}
          onCancel={() => { setJumpTo(null); person ? setMode('view') : onSelect(null); }}
          jumpToWeddings={jumpTo === 'weddings'}
          spouses={person ? person.spouses.map(r => byId.get(r.id)).filter((p): p is Person => !!p) : []}
          onSubmit={(fields, weddings) =>
            run(async () => {
              if (person) {
                await store.update(ns =>
                  weddings.reduce((acc, w) => setMarriage(acc, person.id, w.spouseId, w), updatePerson(ns, person.id, fields)),
                );
                setMode('view');
              } else {
                let newId = '';
                await store.update(ns => {
                  const r = addPerson(ns, fields as any);
                  newId = r.id;
                  return r.nodes;
                });
                onSelect(newId);
              }
            })
          }
        />
      )}

      {person && typeof mode === 'object' && (
        <AddRelationForm
          person={person}
          kind={mode.add}
          nodes={nodes}
          busy={busy}
          onCancel={() => setMode('view')}
          onSubmit={(target, coParentId) =>
            run(async () => {
              if (target.existingId) {
                const err = canLink(nodes, person.id, target.existingId, mode.add);
                if (err) return onError(err);
                await store.update(ns => addRelation(ns, person.id, target.existingId!, mode.add, coParentId));
              } else {
                await store.update(ns => addPerson(ns, target.fields!, { to: person.id, kind: mode.add, coParentId }).nodes);
              }
              setMode('view');
            })
          }
        />
      )}

      {person && mode === 'view' && (
        <>
          <div className="panel-actions">
            {!readOnly && <button onClick={() => { setJumpTo(null); setMode('edit'); }}><Icon name="edit" /> Edytuj dane</button>}
            {canFocus && (
              <button
                onClick={() => {
                  onFocus(person.id);
                  onSelect(null); // close the panel so the re-centred tree is visible, on phones too
                }}
              >
                <Icon name="tree" /> Pokaż drzewo tej osoby
              </button>
            )}
          </div>

          {person.notes && <p className="notes">{person.notes}</p>}

          <PlacesSummary person={person} />

          {!readOnly && <h3>Dodaj</h3>}
          {!readOnly && <div className="panel-actions">
            <button aria-label="Dodaj rodzica" onClick={() => setMode({ add: 'parent' })} disabled={person.parents.length >= MAX_PARENTS}><Icon name="plus" /> Rodzica</button>
            <button aria-label="Dodaj małżonka" onClick={() => setMode({ add: 'spouse' })}><Icon name="plus" /> Małżonka</button>
            <button aria-label="Dodaj dziecko" onClick={() => setMode({ add: 'child' })}><Icon name="plus" /> Dziecko</button>
            <button aria-label="Dodaj rodzeństwo" onClick={() => setMode({ add: 'sibling' })}><Icon name="plus" /> Rodzeństwo</button>
          </div>}

          {GROUPS.map(g => {
            const list = person[g.key];
            if (!list.length) return null;
            return (
              <div key={g.key}>
                <h3>{g.title}</h3>
                <ul className="rel-list">
                  {list.map(r => {
                    const other = byId.get(r.id);
                    if (!other) return null;
                    return (
                      <li key={r.id}>
                        <button className="rel-person" onClick={() => onSelect(other.id)}>
                          <img src={photos[other.id] || avatarUrl(other)} alt="" />
                          <span>
                            <span className="rel-name">{other.label}</span>
                            {g.key === 'spouses' && weddingText(marriageOf(person, other.id)) && (
                              <small className="wedding-line">{weddingText(marriageOf(person, other.id))}</small>
                            )}
                          </span>
                        </button>
                        {g.key === 'spouses' && !readOnly && !unlinking && !marriageOf(person, other.id) && (
                          <button className="link-btn wedding-add" onClick={() => { setJumpTo('weddings'); setMode('edit'); }}>
                            + data ślubu
                          </button>
                        )}
                        {!readOnly && unlinking && <button
                          className="rel-remove"
                          title="Usuń to powiązanie (osoba zostaje w drzewie)"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await store.update(ns => removeRelation(ns, person.id, other.id));
                              setUndo({
                                text: `Odłączono: ${other.label}.`,
                                restore: () => store.update(ns => addRelation(ns, person.id, other.id, g.kind)),
                              });
                            })
                          }
                        >
                          Odłącz
                        </button>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}

          {!readOnly && GROUPS.some(g => person[g.key].length) && (
            <button className="link-btn unlink-toggle" onClick={() => setUnlinking(u => !u)} aria-pressed={unlinking}>
              {unlinking ? 'Gotowe' : 'Odłącz kogoś z krewnych…'}
            </button>
          )}

          {!readOnly && <div className="panel-danger">
            {confirmDelete ? (
              <>
                <span>Usunąć {person.label} z drzewa?</span>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await store.update(ns => deletePerson(ns, person.id));
                      if (photos[person.id]) await store.setPhoto(person.id, null);
                      onSelect(null);
                    })
                  }
                >
                  Tak, usuń
                </button>
                <button onClick={() => setConfirmDelete(false)}>Anuluj</button>
              </>
            ) : (
              <button className="link-btn danger-text" onClick={() => setConfirmDelete(true)}>Usuń osobę z drzewa</button>
            )}
          </div>}
        </>
      )}
    </aside>
  );
}

function PersonForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
  compact,
  spouses = [],
  jumpToWeddings = false,
}: {
  initial?: Partial<Person>;
  submitLabel: string;
  busy: boolean;
  onSubmit: (f: PersonFields & { label: string; gender: Person['gender'] }, weddings: Wedding[]) => void;
  onCancel?: () => void;
  compact?: boolean;
  /** The person's spouses, each with a wedding date and place to fill in. */
  spouses?: Person[];
  jumpToWeddings?: boolean;
}) {
  const weddingsRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (jumpToWeddings) weddingsRef.current?.scrollIntoView({ block: 'center' });
  }, [jumpToWeddings]);
  const name = splitName({ label: initial?.label || '', firstName: initial?.firstName, lastName: initial?.lastName });
  const [f, setF] = useState({
    first: name.first,
    last: name.last,
    maiden: initial?.maidenName || '',
    gender: (initial?.gender as string) || 'female',
    role: initial?.role || '',
    born: initial?.born || '',
    died: initial?.died || '',
    deceased: !!initial?.deceased,
    notes: initial?.notes || '',
    burial: initial?.burial || '',
  });
  const [deathPlace, setDeathPlace] = useState<Place | undefined>(initial?.deathPlace);
  const [weddings, setWeddings] = useState<Wedding[]>(() =>
    spouses.map(sp => {
      const m = initial?.marriages?.find(x => x.spouseId === sp.id);
      return { spouseId: sp.id, date: m?.date || '', place: m?.place || '' };
    }),
  );
  const setWedding = (id: string, patch: Partial<Wedding>) => setWeddings(prev => prev.map(w => (w.spouseId === id ? { ...w, ...patch } : w)));
  const [places, setPlaces] = useState<{ birth?: Place; stops: (Place | undefined)[]; now?: Place }>({
    birth: initial?.birthPlace,
    stops: initial?.stops || [],
    now: initial?.residence,
  });
  const [locating, setLocating] = useState(false);
  const setStop = (i: number, p: Place | undefined) => setPlaces(prev => ({ ...prev, stops: prev.stops.map((s, j) => (j === i ? p : s)) }));
  const moveStop = (i: number, by: number) =>
    setPlaces(prev => {
      const stops = [...prev.stops];
      const j = i + by;
      if (j < 0 || j >= stops.length) return prev;
      [stops[i], stops[j]] = [stops[j], stops[i]];
      return { ...prev, stops };
    });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  return (
    <form
      className="panel-form"
      onSubmit={async e => {
        e.preventDefault();
        const label = joinName(f.first, f.last);
        if (!label || locating) return;
        const { first, last, maiden, ...rest } = f;
        // A place typed and saved straight away has no point on the map yet: look it up first.
        let where = { birthPlace: cleanPlace(places.birth), stops: cleanStops(places.stops), residence: cleanPlace(places.now), deathPlace: cleanPlace(deathPlace) };
        if (!compact && [where.birthPlace, ...(where.stops || []), where.residence, where.deathPlace].some(p => p && !hasPoint(p))) {
          setLocating(true);
          where = await locate(where).finally(() => setLocating(false));
        }
        onSubmit({
          ...rest,
          ...(compact ? {} : where),
          label,
          firstName: first.trim(),
          lastName: last.trim(),
          // Only women get a maiden name; switching to male clears it.
          maidenName: f.gender === 'female' ? maiden.trim() : '',
          gender: f.gender as Person['gender'],
          deceased: f.deceased || !!f.died.trim() || undefined,
          burial: f.burial.trim(),
        }, compact ? [] : weddings.filter(w => {
          const m = initial?.marriages?.find(x => x.spouseId === w.spouseId);
          return (m?.date || '') !== w.date.trim() || (m?.place || '') !== w.place.trim();
        }));
      }}
    >
      <div className="row">
        <label>
          Imię
          <input value={f.first} onChange={set('first')} required autoFocus autoComplete="off" placeholder="np. Anna" />
        </label>
        <label>
          Nazwisko
          <input value={f.last} onChange={set('last')} autoComplete="off" placeholder="np. Kowalska" />
        </label>
      </div>
      <label>
        Płeć
        <select value={f.gender} onChange={set('gender')}>
          <option value="female">Kobieta</option>
          <option value="male">Mężczyzna</option>
        </select>
      </label>
      {f.gender === 'female' && (
        <label>
          Nazwisko panieńskie
          <input value={f.maiden} onChange={set('maiden')} autoComplete="off" placeholder="np. Nowak (jeśli inne niż obecne)" />
        </label>
      )}
      <label>
        Kim jest (opis)
        <input value={f.role} onChange={set('role')} placeholder="np. Babcia ze strony mamy" />
      </label>
      {!compact && (
        <>
          <DateField label="Urodzenie" value={f.born} onChange={born => setF(prev => ({ ...prev, born }))} />
          <DateField label="Śmierć" value={f.died} onChange={died => setF(prev => ({ ...prev, died }))} />
          <label className="check">
            <input type="checkbox" checked={f.deceased} onChange={set('deceased')} /> Osoba nie żyje
          </label>
          {/* Always shown (they used to wait for "Osoba nie żyje", so nobody found them). */}
          <PlaceField label="Miejsce śmierci" value={deathPlace} onChange={setDeathPlace} />
          <label>
            Miejsce pochówku (cmentarz)
            <input value={f.burial} onChange={set('burial')} autoComplete="off" placeholder="np. Cmentarz w Słomczynie" />
          </label>
          {!weddings.length && initial?.id && (
            <p className="combo-note subtle wedding-hint">Datę i miejsce ślubu wpiszesz tutaj, gdy dodasz tej osobie małżonka (przycisk „+ Małżonka” w panelu).</p>
          )}
          {weddings.length > 0 && (
            <fieldset className="weddings-field" ref={weddingsRef}>
              <legend>{weddings.length > 1 ? 'Śluby' : 'Ślub'}</legend>
              {weddings.map(w => {
                const sp = spouses.find(s => s.id === w.spouseId);
                return (
                  <div className="wedding-row" key={w.spouseId}>
                    <DateField label={`Ślub z: ${sp?.label || ''}`} value={w.date} onChange={date => setWedding(w.spouseId, { date })} />
                    <label>
                      Miejsce ślubu
                      <input
                        aria-label={`Miejsce ślubu z: ${sp?.label || ''}`}
                        value={w.place}
                        onChange={e => setWedding(w.spouseId, { place: e.target.value })}
                        autoComplete="off"
                        placeholder="np. Czernidła (par. Słomczyn)"
                      />
                    </label>
                  </div>
                );
              })}
            </fieldset>
          )}
          <fieldset className="places-field">
            <legend>Miejsca zamieszkania</legend>
            <p className="combo-note subtle">Wpisz miejscowość. Po wyjściu z pola pokażę, gdzie znalazłem ją na mapie.</p>
            <PlaceField label="Miejsce urodzenia" value={places.birth} onChange={birth => setPlaces(prev => ({ ...prev, birth }))} />
            {places.stops.map((s, i) => (
              <div className="stop-row" key={i}>
                <PlaceField label={`Przystanek ${i + 1}`} value={s} onChange={p => setStop(i, p)} />
                <div className="stop-tools">
                  <button type="button" aria-label={`Przystanek ${i + 1}: wcześniej`} title="Przesuń wcześniej" disabled={i === 0} onClick={() => moveStop(i, -1)}>↑</button>
                  <button type="button" aria-label={`Przystanek ${i + 1}: później`} title="Przesuń później" disabled={i === places.stops.length - 1} onClick={() => moveStop(i, 1)}>↓</button>
                  <button type="button" aria-label={`Usuń przystanek ${i + 1}`} title="Usuń przystanek" onClick={() => setPlaces(prev => ({ ...prev, stops: prev.stops.filter((_, j) => j !== i) }))}>×</button>
                </div>
              </div>
            ))}
            <button type="button" className="add-stop" onClick={() => setPlaces(prev => ({ ...prev, stops: [...prev.stops, undefined] }))}>
              <Icon name="plus" /> Dodaj przystanek po drodze
            </button>
            <PlaceField
              label={f.deceased || f.died ? 'Ostatnie miejsce zamieszkania' : 'Obecne miejsce zamieszkania'}
              value={places.now}
              onChange={now => setPlaces(prev => ({ ...prev, now }))}
            />
          </fieldset>
          <label>
            Notatki
            <textarea value={f.notes} onChange={set('notes')} rows={3} placeholder="Wspomnienia, miejsca, ciekawostki…" />
          </label>
        </>
      )}
      <div className="panel-actions">
        <button type="submit" className="primary" disabled={busy || locating || !joinName(f.first, f.last)}>{locating ? 'Szukam miejsc na mapie…' : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel}>Anuluj</button>}
      </div>
    </form>
  );
}

/** Birth place, stops and current home, in order, as the panel shows them. */
function PlacesSummary({ person }: { person: Person }) {
  const steps = routeOf(person);
  if (!steps.length) return null;
  return (
    <div className="places-summary">
      <h3>Miejsca</h3>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>
            <span>{s.place.name}</span> <small>{kindLabel(s.kind, person.deceased)}{hasPoint(s.place) ? '' : ' · brak na mapie'}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Add a relative with one name field: type to find someone already in the tree
 * and pick them, or keep typing to add a new person with that name.
 */
function AddRelationForm({
  person,
  kind,
  nodes,
  busy,
  onSubmit,
  onCancel,
}: {
  person: Person;
  kind: RelKind;
  nodes: Person[];
  busy: boolean;
  onSubmit: (target: { existingId?: string; fields?: PersonFields & { label: string; gender: Person['gender'] } }, coParentId?: string) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Person | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [gender, setGender] = useState<string>(kind === 'spouse' ? (person.gender === 'male' ? 'female' : 'male') : 'female');
  const [role, setRole] = useState('');
  const [maiden, setMaiden] = useState('');
  const [coParentId, setCoParentId] = useState(person.spouses[0]?.id || '');
  const suggested = suggestSurname(person, kind, nodes, coParentId || undefined);
  // The surname follows the suggestion (e.g. a different co-parent) until it is edited by hand.
  const [lastName, setLastName] = useState<string | null>(null);
  const last = lastName ?? suggested;
  const byId = new Map(nodes.map(n => [n.id, n]));
  const listId = `rel-options-${kind}`;

  const matches = useMemo(() => searchRelatives(nodes, person.id, kind, query), [nodes, person.id, kind, query]);
  const firstFree = matches.findIndex(m => !m.blocked);
  // Nobody fits (or it is someone new): the last row adds the typed name as a new person at once.
  const quick = picked ? null : quickPerson(query, last, kind, person);
  const quickIdx = matches.length;
  // The highlighted row skips people who cannot be linked here.
  const act =
    active === quickIdx && quick ? quickIdx : matches[active] && !matches[active].blocked ? active : firstFree >= 0 ? firstFree : quick ? quickIdx : -1;
  const quickAdd = () => {
    if (!quick) return;
    onSubmit({ fields: { ...quick, maidenName: undefined, role: undefined } as any }, coParentId || undefined);
  };

  const pick = (n: Person) => {
    setPicked(n);
    setQuery(n.label);
    setOpen(false);
  };

  const coParentPicker = kind === 'child' && person.spouses.length > 0 && (
    <label>
      Drugi rodzic
      <select value={coParentId} onChange={e => setCoParentId(e.target.value)}>
        {person.spouses.map(s => (
          <option key={s.id} value={s.id}>{byId.get(s.id)?.label || s.id}</option>
        ))}
        <option value="">— nieznany —</option>
      </select>
    </label>
  );

  const submit = () => {
    if (picked) return onSubmit({ existingId: picked.id }, coParentId || undefined);
    const label = joinName(query, last);
    if (!query.trim()) return;
    onSubmit(
      { fields: { label, firstName: query.trim(), lastName: last.trim(), maidenName: gender === 'female' ? maiden.trim() || undefined : undefined, gender: gender as Person['gender'], role: role.trim() || undefined } as any },
      coParentId || undefined,
    );
  };

  const showList = open && !picked && (matches.length > 0 || !!quick);

  return (
    <form
      className="panel-form"
      onSubmit={e => {
        e.preventDefault();
        submit();
      }}
    >
      <h3 style={{ marginTop: 0 }}>Dodaj {KIND_LABEL[kind]} dla: {person.label}</h3>
      {coParentPicker}

      <div className="combo">
        <label>
          Imię
          <input
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList ? `${listId}-${act}` : undefined}
            value={query}
            autoFocus
            autoComplete="off"
            placeholder="Wpisz, aby znaleźć kogoś w drzewie albo dodać nową osobę"
            onChange={e => {
              setQuery(e.target.value);
              setPicked(null);
              setOpen(true);
              setActive(0);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={e => {
              if (!showList) return;
              const free = [...matches.map((m, i) => (m.blocked ? -1 : i)).filter(i => i >= 0), ...(quick ? [quickIdx] : [])];
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive(free.find(j => j > act) ?? act); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive([...free].reverse().find(j => j < act) ?? act); }
              if (e.key === 'Enter' && query.trim() && act >= 0) { e.preventDefault(); if (act === quickIdx) quickAdd(); else pick(matches[act].person); }
              if (e.key === 'Escape') setOpen(false);
            }}
          />
        </label>
        {showList && (
          <ul className="combo-list" id={listId} role="listbox" aria-label="Osoby już w drzewie">
            {matches.map(({ person: n, surnameHint, blocked }, i) => (
              <li
                key={n.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === act}
                aria-disabled={blocked ? true : undefined}
                className={[i === act ? 'active' : '', blocked ? 'blocked' : ''].join(' ').trim()}
                onMouseDown={e => e.preventDefault()}
                onMouseEnter={() => !blocked && setActive(i)}
                onClick={() => !blocked && pick(n)}
              >
                {n.label}
                {surnameHint ? <span className="combo-surname"> {surnameHint}</span> : null}
                {n.maidenName ? ` z d. ${n.maidenName}` : ''}{n.role ? ` (${n.role})` : ''}
                {blocked ? <small className="combo-why">{blocked}</small> : null}
              </li>
            ))}
            {quick && (
              <li
                id={`${listId}-${quickIdx}`}
                role="option"
                aria-selected={act === quickIdx}
                className={['combo-new', act === quickIdx ? 'active' : ''].join(' ').trim()}
                onMouseDown={e => e.preventDefault()}
                onMouseEnter={() => setActive(quickIdx)}
                onClick={quickAdd}
              >
                <Icon name="plus" /> Dodaj nową osobę: <strong>{quick.label}</strong>
                <small className="combo-why">{relationWord(kind, quick.gender)} · szczegóły możesz uzupełnić później</small>
              </li>
            )}
          </ul>
        )}
      </div>

      {picked ? (
        <p className="combo-note">
          Połączysz z osobą, która już jest w drzewie: <strong>{picked.label}</strong>.{' '}
          <button type="button" className="link-btn" onClick={() => { setPicked(null); setQuery(''); setOpen(true); }}>Wybierz kogoś innego</button>
        </p>
      ) : (
        <>
          {query.trim() && (
            <p className="combo-note">
              {matches.length ? 'Wybierz kogoś z listy albo dodaj nową osobę.' : 'Nikt w drzewie nie pasuje. Zostanie dodana nowa osoba.'}
            </p>
          )}
          <label>
            Nazwisko
            <input value={last} onChange={e => setLastName(e.target.value)} autoComplete="off" placeholder="np. Kowalska" />
          </label>
          {suggested && last === suggested && <p className="combo-note subtle">Nazwisko podpowiedziane z rodziny. Możesz je zmienić.</p>}
          <label>
            Płeć
            <select value={gender} onChange={e => setGender(e.target.value)}>
              <option value="female">Kobieta</option>
              <option value="male">Mężczyzna</option>
            </select>
          </label>
          {gender === 'female' && (
            <label>
              Nazwisko panieńskie
              <input value={maiden} onChange={e => setMaiden(e.target.value)} autoComplete="off" placeholder="np. Nowak (jeśli inne niż obecne)" />
            </label>
          )}
          <label>
            Kim jest (opis)
            <input value={role} onChange={e => setRole(e.target.value)} placeholder="np. Babcia ze strony mamy" />
          </label>
        </>
      )}

      <div className="panel-actions">
        <button type="submit" className="primary" disabled={busy || (!picked && !query.trim())}>{picked ? 'Połącz' : 'Dodaj'}</button>
        <button type="button" onClick={onCancel}>Anuluj</button>
      </div>
    </form>
  );
}

/** Square-crop and shrink a photo so it fits comfortably in a Firestore document. */
function resizeImage(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('bad image'));
    };
    img.src = url;
  });
}

/**
 * A birth or death date from three short lists: day, month and year. The year alone is enough
 * (often all that is known); the format is always the same. An older entry written by hand stays
 * as it is until a year is picked.
 */
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const parts = dateParts(value);
  const legacy = value.trim() !== '' && !parseDate(value);
  const thisYear = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: thisYear - 1700 + 1 }, (_, i) => String(thisYear - i)), [thisYear]);
  const days = daysIn(parts.m, parts.y);
  const set = (k: 'd' | 'm' | 'y', v: string) => {
    const next = { ...parts, [k]: v };
    if (+next.d > daysIn(next.m, next.y)) next.d = '';
    onChange(joinDate(next.d, next.m, next.y));
  };

  return (
    <fieldset className="date-field">
      <legend>{label}</legend>
      <div className="date-selects">
        <select aria-label={`${label}: dzień`} value={parts.d} disabled={!parts.m} onChange={e => set('d', e.target.value)}>
          <option value="">dzień</option>
          {Array.from({ length: days }, (_, i) => <option key={i} value={String(i + 1)}>{i + 1}</option>)}
        </select>
        <select aria-label={`${label}: miesiąc`} value={parts.m} disabled={!parts.y} onChange={e => set('m', e.target.value)}>
          <option value="">miesiąc</option>
          {MONTH_NAMES.map((n, i) => <option key={n} value={String(i + 1)}>{n}</option>)}
        </select>
        <select aria-label={`${label}: rok`} value={parts.y} onChange={e => set('y', e.target.value)}>
          <option value="">rok</option>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      {value && (
        <button type="button" className="link-btn date-clear" onClick={() => onChange('')}>Wyczyść</button>
      )}
      {legacy && <p className="date-legacy">Wcześniej wpisano: „{value}”. Wybierz rok (i jeśli wiesz, miesiąc i dzień), aby to zastąpić.</p>}
    </fieldset>
  );
}

type Wedding = { spouseId: string; date: string; place: string };

/** "ur. 10 sierpnia 1893, Czernidła · zm. 20 stycznia 1971, Opacz" */
function lifeLine(p: Person): string {
  const part = (word: string, date?: string, place?: Place) => {
    const bits = [date && formatDate(date), place?.name].filter(Boolean);
    return bits.length ? `${word} ${bits.join(', ')}` : '';
  };
  return [part('ur.', p.born, p.birthPlace), part('zm.', p.died, p.deathPlace)].filter(Boolean).join(' · ');
}

/** "ślub 21 lipca 1832, Czernidła" */
function weddingText(m?: { date?: string; place?: string }): string {
  const bits = [m?.date && formatDate(m.date), m?.place].filter(Boolean);
  return bits.length ? `ślub ${bits.join(', ')}` : '';
}
