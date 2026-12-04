# Drzewo Genealogiczne

[![Deploy static content to Pages](https://github.com/Pawel-Zygler/drzewo_genealogiczne/actions/workflows/deploy.yml/badge.svg)](https://github.com/Pawel-Zygler/drzewo_genealogiczne/actions/workflows/deploy.yml)

👉 **[Drzewo na Cloudflare: wspólna wersja, którą edytuje cała rodzina](https://drzewo-genealogiczne.zygler-pawel.workers.dev)**

Zmiany zapisane tam widzą wszyscy. Starsza [wersja na GitHub Pages](https://Pawel-Zygler.github.io/drzewo_genealogiczne/) zapisuje zmiany tylko w Twojej przeglądarce.

Projekt dotyczący mojej rodziny.

**Uwaga do wdrożeń:** Każdy push (zapis do repozytorium) na główną gałąź automatycznie aktualizuje obie wersje: Cloudflare (Workers Builds) i GitHub Pages.

## Edycja drzewa przez link

Każdy, kto ma link do strony, może kliknąć w portret osoby i:

- edytować jej dane (imię, opis, daty, notatki),
- dodać lub zmienić zdjęcie (klik w portret w panelu),
- dodać rodzica, małżonka, dziecko lub rodzeństwo: nową osobę albo kogoś, kto już jest w drzewie,
- odłączyć powiązanie albo usunąć osobę.

Przycisk **+ Dodaj osobę** dodaje osobę bez powiązań. Zmiany widzą od razu wszyscy, którzy mają otwartą stronę.

### Wspólna baza danych (Firebase, darmowy plan)

Bez tej konfiguracji strona działa w **trybie lokalnym**: zmiany zapisują się tylko w przeglądarce, w której je zrobiono.

1. Wejdź na <https://console.firebase.google.com>, zaloguj się kontem Google i kliknij **Utwórz projekt** (np. `drzewo-genealogiczne`; Google Analytics można wyłączyć).
2. W menu **Build → Firestore Database** kliknij **Utwórz bazę danych**, wybierz lokalizację `europe-central2 (Warszawa)` i **tryb produkcyjny**.
3. W zakładce **Reguły** wklej zawartość pliku [`firestore.rules`](firestore.rules) i kliknij **Opublikuj**.
4. W **Ustawieniach projektu** (ikona zębatki) → **Twoje aplikacje** dodaj aplikację **Web** (`</>`). Firebase pokaże obiekt `firebaseConfig = { apiKey: ..., projectId: ..., ... }`. Skopiuj go w całości (od `{` do `}`).
5. W repozytorium na GitHubie: **Settings → Secrets and variables → Actions → zakładka Variables → New repository variable**. Nazwa: `FIREBASE_CONFIG`, wartość: skopiowany obiekt.
6. Uruchom ponownie wdrożenie (**Actions → Deploy static content to Pages → Run workflow**) albo zrób dowolny push.

Przy pierwszym otwarciu strony baza zostanie wypełniona danymi z `src/data/familyTree.ts`. Od tego momentu źródłem prawdy jest baza; późniejsze zmiany w tym pliku nie nadpiszą tego, co ktoś zmienił na stronie.

Te klucze Firebase nie są tajne (trafiają do przeglądarki każdego odwiedzającego); dostęp kontrolują reguły z `firestore.rules`. Każda zmiana zapisuje poprzednią wersję drzewa w kolekcji `trees/main/history`, więc przypadkowe lub złośliwe zmiany można cofnąć z konsoli Firebase.

Lokalnie: utwórz plik `.env.local` z linią `VITE_FIREBASE_CONFIG={"apiKey":"...","projectId":"...",...}` i uruchom `npm run dev`.

## Publiczna wersja na Cloudflare (Worker + D1)

Drzewo działa też jako Cloudflare Worker: strona jest publiczna, a dane trzyma wspólna baza D1, więc wszyscy edytują to samo drzewo (zmiany innych osób pojawiają się w ciągu kilku sekund). Przy pierwszym uruchomieniu baza wypełnia się 47 osobami i zdjęciami przeniesionymi z artefaktu Claude ([`worker/seed.json`](worker/seed.json)); później ten plik nie nadpisuje zmian.

Wdrożenie robi **Cloudflare Workers Builds**: aplikacja `drzewo-genealogiczne` w panelu Cloudflare (**Workers & Pages**) jest połączona z tym repozytorium, więc każdy push na `master` uruchamia `npx wrangler deploy`. Wrangler sam buduje stronę (`npm run build:cloudflare`, pole `build` w [`wrangler.jsonc`](wrangler.jsonc)), a przy pierwszym wdrożeniu tworzy bazę D1 i podpina ją do Workera. Nazwa Workera w panelu musi być taka sama jak `name` w `wrangler.jsonc`. Status i logi wdrożeń: **Workers & Pages → drzewo-genealogiczne → Deployments**.

Opcjonalny **kod rodziny**: jeśli w Cloudflare ustawisz sekret Workera `EDIT_KEY` (**Workers & Pages → drzewo-genealogiczne → Settings → Variables and Secrets**, typ *Secret*), oglądać może każdy, ale zapisywać tylko ktoś, kto wpisze ten kod (strona zapyta o niego raz i zapamięta). Bez `EDIT_KEY` edytować może każdy, kto ma link. Każda zmiana osób zapisuje poprzednią wersję w tabeli `history`.

**Codzienna kopia:** każdej nocy o 00:00 (czasu polskiego) Worker zapisuje kopię całego drzewa razem ze zdjęciami (tabele `snapshots` i `snapshot_photos` w D1). Na stronie można ją obejrzeć z listy **Wersja** w nagłówku, tylko do odczytu; domyślnie zawsze widać aktualne drzewo. Ani strona, ani API nie pozwalają kopii zmienić ani usunąć (da się to zrobić wyłącznie z panelu Cloudflare).

Lokalnie: `npm run dev:cloudflare` (strona i API na <http://localhost:8787>, lokalna baza D1 w `.wrangler/`).

## Wersja jako artefakt Claude

To samo drzewo można opublikować jako artefakt Claude (strona na claude.ai z własną wspólną bazą danych, bez Firebase):

```
npm run build:artifact   # tworzy artifact/drzewo.html
```

W tym trybie dane są w bazie artefaktu (`people/{id}`, `photos/{id}`, `history/*`). Edytować mogą osoby, którym udostępniono artefakt z uprawnieniem do edycji (każdy musi mieć konto Claude). Strona sama nie wypełnia pustej bazy: dane startowe wgrywa Claude.

## Testy

```
npm test            # testy jednostkowe i integracyjne (Vitest), ok. 1 s
npm run test:e2e    # testy end-to-end widoku „Wokół osoby” (Playwright), komputer i telefon
npm run test:all    # wszystko po kolei
```

Piramida testów:

- **Jednostkowe** (`src/data/*.test.ts`): operacje na drzewie (`treeOps`) dla każdego rodzaju krewnego i typowych sytuacji rodzinnych (drugie małżeństwo, przyrodnie rodzeństwo, samotny rodzic, adopcja, trzy pokolenia), odmowy niemożliwych połączeń, pokrewieństwo (`kinship`).
- **Integracyjne** (`src/data/localStore.test.ts`): te same operacje zapisywane przez magazyn lokalny, także po „odświeżeniu”.
- **End-to-end** (`e2e/`): prawdziwa przeglądarka klika w widoku 4: zdjęcia (dodanie, zmiana, usunięcie), edycja i zapis profilu, dodanie osoby, dodanie i odłączenie krewnego każdego rodzaju, usunięcie osoby, nawigacja i wyszukiwarka. Każdy test startuje z własnym, małym drzewem w pamięci przeglądarki.

Przy pierwszym uruchomieniu poza chmurą może być potrzebne `npx playwright install chromium`. Testy uruchamiają się też automatycznie na GitHubie przy każdym pull requeście (`.github/workflows/test.yml`).
