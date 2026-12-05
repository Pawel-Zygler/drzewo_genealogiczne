import { CARD_HEAD, CARD_VARIANT } from '../data/cards';
import { maidenLine, splitName } from '../data/names';
import { lifeYears } from '../data/useTree';

// Person cards follow what MyHeritage, Ancestry and FamilySearch do: the name (bold) and the
// years of life ("1864–1942") are what the eye finds first; the picture is small, and a person
// without a photo gets a quiet silhouette, never big initials. Colour tells man from woman.

export { CARD_HEAD, CARD_VARIANT };

/** Picture size on Całość and Rodami cards. */
export const PORTRAIT = 40;

const TINT: Record<string, [string, string]> = {
  male: ['#dfe6ee', '#8697ad'],
  female: ['#f1e3e5', '#b38b94'],
  other: ['#e3e6dc', '#9aa08f'],
};

/** A neutral silhouette (tinted by sex), drawn locally: no external image service, works offline and inside artifacts. */
export const avatarUrl = (p: { label: string; image?: string; gender?: string }) => {
  if (p.image) return p.image;
  const g = p.gender === 'male' || p.gender === 'female' ? p.gender : 'other';
  const [bg, fg] = TINT[g];
  const hair = g === 'female' ? `<ellipse cx="40" cy="36" rx="19" ry="21" fill="${fg}" opacity="0.75"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="${bg}"/>${hair}<circle cx="40" cy="32" r="14" fill="${fg}"/><path d="M13 80c0-17 12-26 27-26s27 9 27 26z" fill="${fg}"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

/** The picture to show: a real photo always; in the "imie" variant nothing else (null), otherwise the silhouette. */
export function faceOf(p: { id: string; label: string; image?: string; gender?: string }, photos: Record<string, string>): string | null {
  const real = photos[p.id] || p.image;
  if (real) return real;
  return CARD_VARIANT === 'imie' ? null : avatarUrl(p);
}

export const sexClass = (g?: string) => (g === 'male' ? 'm' : g === 'female' ? 'f' : 'u');
export const nameWithCross = (p: { label: string; deceased?: boolean }) => (p.deceased && !p.label.includes('†') ? `${p.label}\u00a0†` : p.label);

/** Card parts shared by Całość (PersonNode) and Rodami: top band, then name, maiden name, years, note. */
export function CardHead({ p, photo }: { p: any; photo?: string }) {
  const face = photo || faceOf(p, {});
  if (CARD_VARIANT === 'imie') {
    const { first } = splitName(p);
    const head = first || p.label;
    return (
      <div className="pcard-head" style={{ height: CARD_HEAD }}>
        {face && <img className="pcard-face small" src={face} alt={p.label} />}
        <span className={`pcard-first${head.length > (face ? 14 : 99) ? ' xlong' : head.length > (face ? 8 : 11) ? ' long' : ''}`} {...(face ? {} : { role: 'img', 'aria-label': p.label })}>{head}</span>
      </div>
    );
  }
  return (
    <div className="pcard-head" style={{ height: CARD_HEAD }}>
      <img className="pcard-face" src={face!} alt={p.label} />
    </div>
  );
}

export function CardBody({ p }: { p: any }) {
  const years = lifeYears(p);
  const maiden = maidenLine(p);
  let title: string;
  if (CARD_VARIANT === 'imie') {
    const { first, last } = splitName(p);
    title = first ? last : '';
    if (p.deceased && !p.label.includes('†')) title = title ? `${title}\u00a0†` : '†';
  } else title = nameWithCross(p);
  return (
    <div className="pcard-body">
      {title && <div className="pcard-name">{title}</div>}
      {maiden && <div className="pcard-maiden">{maiden}</div>}
      {years && <div className="pcard-years">{years}</div>}
      {p.role && p.role.trim() !== years && <div className="pcard-role" title={p.role}>{p.role}</div>}
    </div>
  );
}

// The card's top band is centred vertically in the node box, because that is where
// the layout routes spouse and parent/child connectors; the rest of the card hangs below,
// and the lines to the children run under it.
function PersonNode({ data, height, photo }: { data: any; height: number; photo?: string }) {
  const cls = `pcard ${sexClass(data.gender)}${data.deceased ? ' gone' : ''}${data.isSelected ? ' selected' : data.isRoot ? ' root' : ''}`;
  return (
    <div className="pcard-wrap" style={{ paddingTop: height / 2 - CARD_HEAD / 2 }}>
      <CardHead p={data} photo={photo} />
      <CardBody p={data} />
      <span className={cls} aria-hidden="true" style={{ top: height / 2 - CARD_HEAD / 2 }} />
    </div>
  );
}

export default PersonNode;
