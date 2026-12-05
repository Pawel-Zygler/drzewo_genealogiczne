import { useEffect, useState } from 'react';
import { listSnapshots, type SnapshotInfo } from '../data/cloudflareStore';

/** "4 grudnia 2026" from "2026-12-04". */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Lets anyone look at the daily copies of the tree (made at midnight, read-only).
 * `value` is null for the current tree, which is always the default.
 */
export default function SnapshotPicker({ value, onChange }: { value: string | null; onChange: (day: string | null) => void }) {
  const [snaps, setSnaps] = useState<SnapshotInfo[]>([]);
  useEffect(() => {
    listSnapshots().then(setSnaps);
  }, []);
  if (!snaps.length) return null;
  // Rarely used, so it sits in a small menu instead of taking a row of the header.
  return (
    <details className="header-menu">
      <summary>Kopie</summary>
      <div className="header-menu-pop">
    <label className="snapshot-picker" title="Kopia całego drzewa zapisywana codziennie o północy. Można ją tylko oglądać.">
      <span>Wersja drzewa:</span>
      <select value={value ?? ''} onChange={e => onChange(e.target.value || null)}>
        <option value="">Aktualna</option>
        {snaps.map(s => (
          <option key={s.day} value={s.day}>
            Kopia z {dayLabel(s.day)} ({s.people} os.)
          </option>
        ))}
      </select>
    </label>
      <p className="header-menu-note">Kopia całego drzewa jest zapisywana codziennie o północy. Można ją tylko oglądać.</p>
      </div>
    </details>
  );
}
