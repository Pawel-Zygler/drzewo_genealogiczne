import type { Person } from '../data/treeOps';
import type { Photos } from '../data/store';
import { lifeSpan } from '../data/useTree';
import { pedigreeSlots } from '../data/pedigree';
import { maidenLine } from '../data/names';
import { faceOf } from './PersonNode';

// "Klepsydra" mode of Wokół osoby: ancestors widen upwards, descendants downwards,
// the chosen person in the waist (like the hourglass chart in Gramps).

const UP = ['Rodzice', 'Dziadkowie', 'Pradziadkowie'];
const DOWN = ['Dzieci', 'Wnuki', 'Prawnuki'];

type Props = {
  person: Person;
  byId: Map<string, Person>;
  photos: Photos;
  up: number;
  down: number;
  onGo: (id: string) => void;
  onOpen: (id: string) => void;
  onMore: (dir: 'up' | 'down') => void;
};

export default function Hourglass({ person, byId, photos, up, down, onGo, onOpen, onMore }: Props) {
  const nodes = [...byId.values()];
  const slots = pedigreeSlots(nodes, person.id, up + 1);
  const ancestorRows = Array.from({ length: up }, (_, i) => {
    const g = i + 1;
    return slots.slice(2 ** g, 2 ** (g + 1)).map((id, k) => ({ id, n: 2 ** g + k }));
  });
  const moreUp = ancestorRows[up - 1]?.some(s => s.id && byId.get(s.id)!.parents.length > 0);

  const descendantRows: Person[][] = [];
  let level: Person[] = [person];
  for (let g = 0; g < down; g++) {
    level = level.flatMap(p => p.children.map(c => byId.get(c.id)).filter((c): c is Person => !!c));
    level = [...new Map(level.map(p => [p.id, p])).values()];
    if (!level.length) break;
    descendantRows.push(level);
  }
  const moreDown = (descendantRows[descendantRows.length - 1] || []).some(p => p.children.length > 0) && descendantRows.length === down;

  const card = (p: Person, big = false) => (
    <button key={p.id} className={`hg-card${big ? ' me' : ''}${p.deceased ? ' gone' : ''}`} onClick={() => (big ? onOpen(p.id) : onGo(p.id))} title={big ? 'Szczegóły i edycja' : 'Przejdź do tej osoby'}>
      {faceOf(p, photos) && <img src={faceOf(p, photos)!} alt="" />}
      <span>
        <strong>{p.deceased && !p.label.includes('†') ? `${p.label} †` : p.label}</strong>
        {maidenLine(p) && <em>{maidenLine(p)}</em>}
        {lifeSpan(p) && <small>{lifeSpan(p)}</small>}
      </span>
    </button>
  );

  const spouses = person.spouses.map(r => byId.get(r.id)).filter((p): p is Person => !!p);

  return (
    <div className="hg">
      {moreUp && (
        <button className="hg-more" onClick={() => onMore('up')}>Więcej pokoleń w górę</button>
      )}
      {[...ancestorRows].reverse().map((row, ri) => {
        const g = up - ri;
        if (!row.some(s => s.id)) return null;
        return (
          <section key={g} className="hg-row" aria-label={UP[g - 1] || `${g + 1}. pokolenie wstecz`}>
            <h3>{UP[g - 1] || `${g + 1}. pokolenie wstecz`}</h3>
            <div className="hg-cards">
              {row.map(({ id, n }) =>
                id ? card(byId.get(id)!) : slots[n >> 1] ? <span key={n} className="hg-card empty">{n % 2 ? 'matka nieznana' : 'ojciec nieznany'}</span> : <span key={n} className="hg-gap" />,
              )}
            </div>
          </section>
        );
      })}
      <section className="hg-row hg-waist" aria-label="Wybrana osoba">
        <div className="hg-cards">
          {card(person, true)}
          {spouses.map(s => (
            <span key={s.id} className="hg-spouse">
              <span className="hg-amp">i</span>
              {card(s)}
            </span>
          ))}
        </div>
      </section>
      {descendantRows.map((row, g) => (
        <section key={g} className="hg-row" aria-label={DOWN[g] || `${g + 1}. pokolenie w dół`}>
          <h3>{DOWN[g] || `${g + 1}. pokolenie w dół`}</h3>
          <div className="hg-cards">{row.map(p => card(p))}</div>
        </section>
      ))}
      {moreDown && (
        <button className="hg-more" onClick={() => onMore('down')}>Więcej pokoleń w dół</button>
      )}
      {!ancestorRows.some(r => r.some(s => s.id)) && !descendantRows.length && (
        <p className="ff-alone">Ta osoba nie ma jeszcze w drzewie ani przodków, ani potomków.</p>
      )}
    </div>
  );
}
