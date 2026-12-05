import type { ReactElement } from 'react';
import type { Person } from '../data/treeOps';
import { avatarUrl } from './PersonNode';
import type { Photos } from '../data/store';
import { hasPoint } from '../data/places';

// The "Wachlarz" mode of Rodowód: the person in the middle, each ring one
// generation back, father's side on the left and mother's on the right.

export type FanColor = 'rod' | 'dane';

const RINGS = [78, 96, 96, 92, 86, 80, 74]; // ring thickness by generation (0 = the person)
export const fanRadius = (G: number) => RINGS.slice(0, G).reduce((a, b) => a + b, 0);
export const FAN_PAD = 24;
export const fanSize = (G: number) => ({ width: 2 * (fanRadius(G) + FAN_PAD), height: fanRadius(G) + FAN_PAD * 2 + 30 });

const FAMILY: Record<string, string> = {
  zygler: 'Zyglerowie',
  siudzinski: 'Siudzińscy',
  franciszek: 'Wiewiórowie',
  leon: 'Wiewiórowie',
  dominik: 'Dominikowie',
  kujawski: 'Kujawscy',
};
const ROD_COLORS = ['#cdb98f', '#9fb5a1', '#bfa0aa', '#a9b8cc', '#d1ad8e', '#b7b28a', '#a7c0bd'];
const DATA_COLORS = ['#e7e2d6', '#d8cfb4', '#c3b07c', '#a88d47']; // 0..3 of: date, photo, place

const familyKey = (p: Person) => (p.branch && p.branch !== 'other' ? FAMILY[p.branch] || p.branch : '');

/** Families present in the fan, in a stable order, each with its colour. */
export function fanLegend(people: Person[]): { name: string; color: string }[] {
  const names = [...new Set(people.map(familyKey).filter(Boolean))];
  return names.map((name, i) => ({ name, color: ROD_COLORS[i % ROD_COLORS.length] }));
}

export const completeness = (p: Person, photos: Photos) =>
  Number(!!p.born) + Number(!!photos[p.id]) + Number([p.birthPlace, p.residence, ...(p.stops || [])].some(x => x && hasPoint(x)));

type Props = {
  slots: (string | null)[];
  G: number;
  byId: Map<string, Person>;
  photos: Photos;
  color: FanColor;
  selectedId?: string | null;
  readOnly?: boolean;
  onPick: (id: string) => void;
  /** An empty place was clicked: open the child whose parent is missing. */
  onEmpty: (childId: string) => void;
};

export default function FanChart({ slots, G, byId, photos, color, selectedId, readOnly, onPick, onEmpty }: Props) {
  const R = fanRadius(G);
  const { width, height } = fanSize(G);
  const cx = width / 2;
  const cy = R + FAN_PAD + 8;
  const inner = (g: number) => RINGS.slice(0, g).reduce((a, b) => a + b, 0);
  const pt = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy - r * Math.sin(a)).toFixed(1)}`;
  const sector = (r0: number, r1: number, a0: number, a1: number) =>
    `M ${pt(r1, a0)} A ${r1} ${r1} 0 0 1 ${pt(r1, a1)} L ${pt(r0, a1)} A ${r0} ${r0} 0 0 0 ${pt(r0, a0)} Z`;

  const known = slots.filter(Boolean).map(id => byId.get(id!)!).filter(Boolean);
  const legend = fanLegend(known);
  const fill = (p: Person) => {
    if (color === 'dane') return DATA_COLORS[completeness(p, photos)];
    return legend.find(l => l.name === familyKey(p))?.color || '#dcdcd2';
  };

  const cells: ReactElement[] = [];
  for (let g = 1; g < G; g++) {
    const count = 2 ** g;
    const r0 = inner(g);
    const r1 = r0 + RINGS[g];
    for (let i = 0; i < count; i++) {
      const n = count + i; // Ahnentafel number: father's side first, drawn from the left
      const a0 = Math.PI - (i * Math.PI) / count;
      const a1 = Math.PI - ((i + 1) * Math.PI) / count;
      const am = (a0 + a1) / 2;
      const rm = (r0 + r1) / 2;
      const id = slots[n];
      const p = id ? byId.get(id) : undefined;
      const child = slots[n >> 1];
      if (!p && !child) {
        cells.push(<path key={n} d={sector(r0, r1, a0, a1)} className="fan-cell void" />);
        continue;
      }
      // Text runs along the ring near the middle and along the radius further out, where cells get narrow.
      const deg = (am * 180) / Math.PI;
      const radial = g >= 3;
      const rot = radial ? (am > Math.PI / 2 ? 180 - deg : -deg) : 90 - deg;
      const [x, y] = pt(rm, am).split(' ').map(Number);
      const words = p ? shortName(p, g) : [readOnly ? (n % 2 ? 'matka?' : 'ojciec?') : n % 2 ? '+ matka' : '+ ojciec'];
      const fs = g <= 2 ? 15 : g === 3 ? 13 : 11.5;
      cells.push(
        <g
          key={n}
          className={`fan-cell${p ? '' : ' empty'}${p && selectedId === p.id ? ' selected' : ''}`}
          role="button"
          tabIndex={0}
          aria-label={p ? p.label : `Dodaj ${n % 2 ? 'matkę' : 'ojca'}: ${byId.get(child!)?.label}`}
          onClick={() => (p ? onPick(p.id) : onEmpty(child!))}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (p ? onPick(p.id) : onEmpty(child!))}
        >
          <path d={sector(r0, r1, a0, a1)} style={p ? { fill: fill(p) } : undefined} />
          <text transform={`rotate(${rot.toFixed(1)} ${x} ${y})`} x={x} y={y} fontSize={fs}>
            {words.map((w, k) => (
              <tspan key={k} x={x} dy={k === 0 ? `${(-(words.length - 1) * 0.55).toFixed(2)}em` : '1.1em'} className={k > 0 ? 'sub' : ''}>
                {w}
              </tspan>
            ))}
          </text>
        </g>,
      );
    }
  }

  const root = slots[1] ? byId.get(slots[1]!) : undefined;
  return (
    <div className="fan-wrap" style={{ width, height: height + (legend.length || color === 'dane' ? 40 : 0) }}>
      <svg width={width} height={height} className="fan">
        <text x={FAN_PAD} y={18} className="fan-side">strona ojca</text>
        <text x={width - FAN_PAD} y={18} className="fan-side" textAnchor="end">strona matki</text>
        {cells}
        {root && (
          <g className="fan-root" role="button" tabIndex={0} aria-label={root.label} onClick={() => onPick(root.id)}>
            <path d={`M ${cx - RINGS[0]} ${cy} A ${RINGS[0]} ${RINGS[0]} 0 0 1 ${cx + RINGS[0]} ${cy} Z`} />
            <clipPath id="fan-root-clip">
              <circle cx={cx} cy={cy - 40} r={24} />
            </clipPath>
            <image href={photos[root.id] || avatarUrl(root)} x={cx - 24} y={cy - 64} width={48} height={48} clipPath="url(#fan-root-clip)" preserveAspectRatio="xMidYMid slice" />
            <text x={cx} y={cy - 6} textAnchor="middle">{root.firstName || root.label.split(' ')[0]}</text>
          </g>
        )}
      </svg>
      <div className="fan-legend">
        {color === 'rod'
          ? legend.map(l => (
              <span key={l.name}><i style={{ background: l.color }} /> {l.name}</span>
            ))
          : ['nic', '1 z 3', '2 z 3', 'data, zdjęcie i miejsce'].map((t, i) => (
              <span key={t}><i style={{ background: DATA_COLORS[i] }} /> {t}</span>
            ))}
      </div>
    </div>
  );
}

function year(s?: string) {
  return s?.match(/\d{4}/)?.[0] || '';
}

/** One to three short lines that fit the cell of generation g. */
function shortName(p: Person, g: number): string[] {
  const label = p.label.replace(/\s*†\s*/g, ' ').trim();
  const first = p.firstName || label.split(' ')[0];
  const last = p.lastName ?? label.split(' ').slice(1).join(' ');
  const years = [year(p.born), year(p.died)].filter(Boolean).join('–') || (p.deceased ? '†' : '');
  if (g <= 2) return [first, last, years].filter(Boolean);
  if (g === 3) return [first, last].filter(Boolean);
  return [first];
}
