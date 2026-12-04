import { useEffect, useId, useRef, useState } from 'react';
import { findPlaces, hasPoint, type Place, type PlaceHit } from '../data/places';

type Props = {
  label: string;
  value: Place | undefined;
  onChange: (p: Place | undefined) => void;
};

const near = (a: Place, b: PlaceHit) => hasPoint(a) && Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;

/**
 * A place typed by name. When the field is left (or Enter pressed) the name is looked up and the
 * first match becomes its point on the map; other places with the same name can be picked from a list.
 */
export default function PlaceField({ label, value, onChange }: Props) {
  const id = useId();
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'none'>('idle');
  const latest = useRef(value);
  latest.current = value;
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const name = value?.name || '';

  const lookUp = async () => {
    const asked = name.trim();
    if (asked.length < 2) return;
    setState('busy');
    const found = await findPlaces(asked);
    // The answer is for the text that was asked about; ignore it if the field changed meanwhile.
    if (!alive.current || (latest.current?.name || '').trim() !== asked) return;
    setHits(found);
    setState(found.length ? 'idle' : 'none');
    if (found.length && !hasPoint(latest.current)) onChange({ name: asked, lat: found[0].lat, lon: found[0].lon });
  };

  const picked = value && hits ? hits.findIndex(h => near(value, h)) : -1;

  return (
    <div className="place-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={name}
        autoComplete="off"
        placeholder="np. Olsztyn"
        onChange={e => {
          setHits(null);
          setState('idle');
          onChange(e.target.value ? { name: e.target.value } : undefined);
        }}
        onBlur={() => !hasPoint(value) && lookUp()}
        onKeyDown={e => {
          if (e.key === 'Enter' && name.trim() && !hasPoint(value)) {
            e.preventDefault(); // find the place first; a second Enter saves the form
            lookUp();
          }
        }}
      />
      <div className="place-status" aria-live="polite">
        {state === 'busy' && <span>Szukam na mapie…</span>}
        {state === 'none' && <span className="warn">Nie znalazłem tego miejsca na mapie. Zapiszę samą nazwę.</span>}
        {state === 'idle' && hasPoint(value) && (
          <span className="ok">
            Na mapie{hits && picked >= 0 && hits[picked].detail ? `: ${hits[picked].detail}` : ''}
            {!hits && (
              <>
                {' · '}
                <button type="button" className="link-btn" onClick={lookUp}>inne miejsce o tej nazwie?</button>
              </>
            )}
          </span>
        )}
      </div>
      {hits && hits.length > 1 && hasPoint(value) && (
        <select
          aria-label={`${label}: które miejsce`}
          value={picked}
          onChange={e => {
            const h = hits[Number(e.target.value)];
            if (h) onChange({ name: name.trim(), lat: h.lat, lon: h.lon });
          }}
        >
          {picked < 0 && <option value={-1}>wybrane wcześniej</option>}
          {hits.map((h, i) => (
            <option key={i} value={i}>{h.name}{h.detail ? ` (${h.detail})` : ''}</option>
          ))}
        </select>
      )}
    </div>
  );
}
