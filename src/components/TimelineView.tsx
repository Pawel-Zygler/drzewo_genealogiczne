import { useMemo, useState, type MouseEvent } from 'react';
import type { TreeStore } from '../data/store';
import { useTree } from '../data/useTree';
import { ageIn, axisRange, HISTORY, lifelines } from '../data/lifelines';
import { viewerId } from '../data/kinship';
import { faceOf } from './PersonNode';
import PersonPanel from './PersonPanel';
import StoreBadge from './StoreBadge';

const FAMILY: Record<string, string> = {
  zygler: 'Zyglerowie',
  siudzinski: 'Siudzińscy',
  franciszek: 'Wiewiórowie',
  leon: 'Wiewiórowie',
  dominik: 'Dominikowie',
};

const lata = (n: number) => (n === 1 ? 'rok' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'lata' : 'lat');

/** Version 7: who lived when, as lines on one axis of years with Polish history behind them. */
export default function TimelineView({ store }: { store: TreeStore }) {
  const { nodes, photos, error, setError } = useTree(store);
  const [family, setFamily] = useState('all');
  const [year, setYear] = useState<number | null>(1944);
  const [panelId, setPanelId] = useState<string | null | undefined>(undefined);
  const now = new Date().getFullYear();

  const { lines, undated } = useMemo(() => lifelines(nodes || [], now), [nodes, now]);
  const families = useMemo(() => [...new Set(lines.map(l => FAMILY[l.person.branch || ''] || '').filter(Boolean))], [lines]);
  const shown = family === 'all' ? lines : lines.filter(l => FAMILY[l.person.branch || ''] === family);
  const [y0, y1] = axisRange(lines, now);
  const pc = (y: number) => `${(((y - y0) / (y1 - y0)) * 100).toFixed(3)}%`;
  const ticks = Array.from({ length: Math.floor((y1 - y0) / 10) + 1 }, (_, i) => y0 + i * 10).filter(t => t <= y1);
  const me = viewerId(nodes || []);

  const pickYear = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const y = Math.round(y0 + ((e.clientX - r.left) / r.width) * (y1 - y0));
    setYear(Math.min(now, Math.max(y0, y)));
  };
  const alive = year === null ? [] : shown.filter(l => ageIn(l, year) !== null);

  return (
    <div className="alt-view tl-view">
      <div className="alt-toolbar">
        <label className="alt-field">
          <span>Ród:</span>
          <select value={family} onChange={e => setFamily(e.target.value)}>
            <option value="all">Wszyscy z datą ({lines.length})</option>
            {families.map(f => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </label>
        <label className="alt-field">
          <span>Rok:</span>
          <input
            type="number"
            inputMode="numeric"
            min={y0}
            max={now}
            value={year ?? ''}
            onChange={e => setYear(e.target.value ? Number(e.target.value) : null)}
            aria-label="Rok"
          />
        </label>
        <StoreBadge store={store} />
      </div>
      <div className="alt-scroll tl-body">
        {nodes === null && !error && <div className="tree-loading">Wczytywanie drzewa…</div>}
        {nodes && (
          <>
            {year !== null && (
              <p className="tl-answer">
                <b>{year}</b>
                {HISTORY.filter(h => year >= h.from && year <= h.to).map(h => ` · ${h.label}`).join('')}
                {': '}
                {alive.length
                  ? alive.map(l => `${l.person.firstName || l.person.label.split(' ')[0]} ${ageIn(l, year)} ${lata(ageIn(l, year)!)}`).join(', ')
                  : 'nikt z osób z datą jeszcze nie żył.'}
              </p>
            )}
            <div className="tl-grid">
              <div className="tl-axis" onClick={pickYear} title="Kliknij rok">
                {ticks.map(t => (
                  <span key={t} style={{ left: pc(t) }}>{t}</span>
                ))}
              </div>
              <div className="tl-rows">
                <div className="tl-history" aria-hidden="true">
                  {HISTORY.map(h => (
                    <div key={h.label} className={`tl-era${h.from === h.to ? ' tick' : ''}`} style={{ left: pc(h.from), width: h.from === h.to ? undefined : `calc(${pc(h.to + 1)} - ${pc(h.from)})` }}>
                      <b>{h.short}</b>
                    </div>
                  ))}
                  {year !== null && <div className="tl-year" style={{ left: pc(year + 0.5) }} />}
                </div>
                {shown.map(l => {
                  const age = year === null ? null : ageIn(l, year);
                  return (
                    <div key={l.person.id} className={`tl-row${l.person.id === me ? ' me' : ''}`}>
                      <button className="tl-name" onClick={() => setPanelId(l.person.id)}>
                        {faceOf(l.person, photos) && <img src={faceOf(l.person, photos)!} alt="" />}
                        <span>{l.person.label}</span>
                      </button>
                      <div className="tl-lane" onClick={pickYear}>
                        <button
                          className={`tl-life${l.fromGuess ? ' guess' : ''}${l.openEnd ? ' open' : ''}${l.person.deceased ? ' gone' : ''}`}
                          style={{ left: pc(l.from), width: `calc(${pc(l.to + 1)} - ${pc(l.from)})` }}
                          title={`${l.person.label}: ${l.fromGuess ? 'ok. ' : ''}${l.from}${l.died ? `–${l.died}` : l.openEnd ? '–?' : ''}`}
                          onClick={e => {
                            e.stopPropagation();
                            setPanelId(l.person.id);
                          }}
                          aria-label={`${l.person.label}, ur. ${l.from}${l.died ? `, zm. ${l.died}` : ''}`}
                        />
                        {age !== null && (
                          <span className="tl-age" style={{ left: pc(year! + 0.5) }}>
                            {age}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="tl-legend">
              <span><i className="solid" /> znane lata</span>
              <span><i className="guess" /> rok z opisu</span>
              <span><i className="open" /> data śmierci nieznana</span>
              <span>Kliknij oś albo kreskę, żeby zobaczyć wiek wszystkich w danym roku.</span>
            </p>
            {undated.length > 0 && (
              <details className="tl-undated">
                <summary>Bez roku urodzenia: {undated.length} {undated.length === 1 ? 'osoba' : undated.length < 5 ? 'osoby' : 'osób'}</summary>
                <p>Wystarczy sam rok, żeby osoba pojawiła się na osi.</p>
                <div className="gaps-chips">
                  {undated.map(p => (
                    <button key={p.id} onClick={() => setPanelId(p.id)}>{p.label}</button>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </div>
      {error && <div className="tree-toast" role="alert" onClick={() => setError(null)}>{error}</div>}
      {panelId !== undefined && nodes && (
        <PersonPanel
          personId={panelId}
          nodes={nodes}
          photos={photos}
          store={store}
          canFocus={false}
          onSelect={id => setPanelId(id === null ? undefined : id)}
          onFocus={() => {}}
          onError={setError}
        />
      )}
    </div>
  );
}
