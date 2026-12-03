import type { TreeStore } from '../data/store';

/** Says where changes go, but only when that is a surprise: local-only saving or view-only access. */
export default function StoreBadge({ store }: { store: TreeStore }) {
  if (store.readOnly) {
    return (
      <span className={`store-badge ${store.mode}`} title="Możesz oglądać drzewo, ale nie możesz go zmieniać.">
        ● Tylko podgląd
      </span>
    );
  }
  if (store.mode !== 'local') return null;
  return (
    <span className="store-badge local" title="Brak konfiguracji bazy danych: zmiany zapisują się tylko w tej przeglądarce.">
      ● Tryb lokalny
    </span>
  );
}
