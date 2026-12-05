# Drzewo Genealogiczne

## 👉 [Otwórz drzewo rodziny](https://drzewo-genealogiczne.zygler-pawel.workers.dev)

To jest drzewo genealogiczne naszej rodziny: zdjęcia, imiona, daty i historie bliskich w jednym miejscu. Wystarczy otworzyć link powyżej, na komputerze albo w telefonie. Nie trzeba niczego instalować ani zakładać konta.

Kliknij w zdjęcie osoby, żeby zobaczyć jej dane. W okienku, które się pokaże, możesz coś poprawić, dodać zdjęcie albo dopisać krewnego. Zmiany od razu widzi cała rodzina, a co noc zapisuje się kopia drzewa, więc niczego nie da się przypadkiem zepsuć na zawsze.

---

Wszystko poniżej jest dla osób, które zajmują się stroną od strony technicznej. Kliknij nagłówek, żeby go rozwinąć.

<details>
<summary><b>O projekcie i wdrożeniach</b></summary>

[![Deploy static content to Pages](https://github.com/Pawel-Zygler/drzewo_genealogiczne/actions/workflows/deploy.yml/badge.svg)](https://github.com/Pawel-Zygler/drzewo_genealogiczne/actions/workflows/deploy.yml)

👉 **[Drzewo na Cloudflare: wspólna wersja, którą edytuje cała rodzina](https://drzewo-genealogiczne.zygler-pawel.workers.dev)**

Zmiany zapisane tam widzą wszyscy. Starsza [wersja na GitHub Pages](https://Pawel-Zygler.github.io/drzewo_genealogiczne/) zapisuje zmiany tylko w Twojej przeglądarce.

Projekt dotyczący mojej rodziny.

**Uwaga do wdrożeń:** Każdy push (zapis do repozytorium) na główną gałąź automatycznie aktualizuje obie wersje: Cloudflare (Workers Builds) i GitHub Pages.

</details>

<details>
<summary><b>Edycja drzewa przez link</b></summary>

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

</details>

<details>
<summary><b>Publiczna wersja na Cloudflare (Worker + D1)</b></summary>

## Publiczna wersja na Cloudflare (Worker + D1)

Drzewo działa też jako Cloudflare Worker: strona jest publiczna, a dane trzyma wspólna baza D1, więc wszyscy edytują to samo drzewo (zmiany innych osób pojawiają się w ciągu kilku sekund). Przy pierwszym uruchomieniu baza wypełnia się 47 osobami i zdjęciami przeniesionymi z artefaktu Claude ([`worker/seed.json`](worker/seed.json)); później ten plik nie nadpisuje zmian.

Wdrożenie robi **Cloudflare Workers Builds**: aplikacja `drzewo-genealogiczne` w panelu Cloudflare (**Workers & Pages**) jest połączona z tym repozytorium, więc każdy push na `master` uruchamia `npx wrangler deploy`. Wrangler sam buduje stronę (`npm run build:cloudflare`, pole `build` w [`wrangler.jsonc`](wrangler.jsonc)), a przy pierwszym wdrożeniu tworzy bazę D1 i podpina ją do Workera. Nazwa Workera w panelu musi być taka sama jak `name` w `wrangler.jsonc`. Status i logi wdrożeń: **Workers & Pages → drzewo-genealogiczne → Deployments**.

Opcjonalny **kod rodziny**: jeśli w Cloudflare ustawisz sekret Workera `EDIT_KEY` (**Workers & Pages → drzewo-genealogiczne → Settings → Variables and Secrets**, typ *Secret*), oglądać może każdy, ale zapisywać tylko ktoś, kto wpisze ten kod (strona zapyta o niego raz i zapamięta). Bez `EDIT_KEY` edytować może każdy, kto ma link. Każda zmiana osób zapisuje poprzednią wersję w tabeli `history`.

**Codzienna kopia:** każdej nocy o 00:00 (czasu polskiego) Worker zapisuje kopię całego drzewa razem ze zdjęciami (tabele `snapshots` i `snapshot_photos` w D1). Na stronie można ją obejrzeć z listy **Wersja** w nagłówku, tylko do odczytu; domyślnie zawsze widać aktualne drzewo. Ani strona, ani API nie pozwalają kopii zmienić ani usunąć (da się to zrobić wyłącznie z panelu Cloudflare).

Lokalnie: `npm run dev:cloudflare` (strona i API na <http://localhost:8787>, lokalna baza D1 w `.wrangler/`).

</details>

<details>
<summary><b>Wersja jako artefakt Claude</b></summary>

## Wersja jako artefakt Claude

To samo drzewo można opublikować jako artefakt Claude (strona na claude.ai z własną wspólną bazą danych, bez Firebase):

```
npm run build:artifact   # tworzy artifact/drzewo.html
```

W tym trybie dane są w bazie artefaktu (`people/{id}`, `photos/{id}`, `history/*`). Edytować mogą osoby, którym udostępniono artefakt z uprawnieniem do edycji (każdy musi mieć konto Claude). Strona sama nie wypełnia pustej bazy: dane startowe wgrywa Claude.

</details>

<details>
<summary><b>Zasady z naprawionych błędów</b></summary>

## Zasady z naprawionych błędów

Każdy znaleziony błąd zamienia się w zasadę zapisaną tutaj i w test Playwright, który pilnuje, żeby błąd nie wrócił. Przy naprawie kolejnego błędu dopisz nowy punkt z odnośnikiem do testu (`e2e/…`). Testy z numerem zasady są w `e2e/zasady.spec.ts`, pozostałe w plikach podanych niżej.

1. **Wyszukiwarka przy dodawaniu krewnego znajduje osoby po nazwisku rodziny**, także zapisane samym imieniem (np. „Marian” znajdzie się po wpisaniu „Wiewióra”, bo nazwisko dziedziczy po ojcu), bez polskich znaków i po imieniu z nazwiskiem. Osób, których nie można podpiąć, nie chowa: pokazuje je wyszarzone z powodem. Test: `e2e/wyszukiwanie-krewnego.spec.ts`, `e2e/krewni.spec.ts` („jedno pole do dodawania krewnego”). (PR 28)
2. **Widoki otwierają się na „Ty”**, rozpoznanym po identyfikatorze, a nie po dopisku „(Ty)” w nazwie. Rodowód otwiera się na dziecku „Ty”, gdy „Ty” nie ma wpisanych rodziców. Test: `e2e/zasady.spec.ts` (zasada 2), `e2e/nawigacja.spec.ts`. (PR 27)
3. **Lista miejsc na Mapie nie oznacza miejsc jako „brak na mapie”** po ponownym wczytaniu drzewa; „brak na mapie” jest tylko przy miejscu bez współrzędnych. Test: `e2e/zasady.spec.ts` (zasada 3), `e2e/mapa.spec.ts`. (PR 27)
4. **W widoku całego drzewa każda osoba jest dokładnie raz**, także rodzic kogoś, kto wżenił się w rodzinę (wcześniej dublowała się cała gałąź). Test: `e2e/zasady.spec.ts` (zasada 4), `src/data/layout.test.ts`.
5. **Na telefonie nic nie wystaje w bok** w żadnym widoku: nagłówek i paski narzędzi zawijają się zamiast rozpychać ekran. Test: `e2e/zasady.spec.ts` (zasada 5).
6. **„Dodaj osobę” nie nachodzi na filtry** i żaden przycisk paska narzędzi nie jest ucięty, na komputerze i telefonie. Test: `e2e/pasek.spec.ts`.
7. **Osoba połączona z kimś, kto wżenił się w rodzinę, pojawia się w Drzewie** pod tym rodzicem, także na telefonie; przycisk zamknięcia panelu ma co najmniej 44 px. Test: `e2e/tablica.spec.ts`.
8. **Dziecko dopisane do złej rodziny można całkiem odłączyć**, a lista osób do podpięcia nie pozwala wybrać niemożliwego połączenia (przy pustym polu ich nie ma, po wpisaniu są wyszarzone z powodem). Test: `e2e/kombinacje.spec.ts`.
9. **Kogo nie ma w wyszukiwarce, można dodać jednym kliknięciem.** Przy dodawaniu krewnego lista zawsze kończy się opcją „Dodaj nową osobę: Imię Nazwisko” (samo imię dostaje nazwisko rodziny, płeć jest zgadywana z imienia, małżonek dostaje przeciwną). Osoba od razu powstaje i jest podpięta, szczegóły uzupełnia się później, jak w MyHeritage czy FamilySearch. Osoby o podobnym imieniu są wyżej na liście, żeby nie dodać kogoś drugi raz. Test: `e2e/wyszukiwanie-krewnego.spec.ts` (zasada 9).
10. **Pola ślubu i pochówku widać od razu.** W „Edytuj dane” miejsce śmierci i miejsce pochówku są zawsze widoczne, także u osoby, której nie oznaczono jako zmarłej (wcześniej pojawiały się dopiero po zaznaczeniu „Osoba nie żyje”, więc nikt ich nie znalazł). Sekcja „Ślub” ma datę i miejsce dla każdego małżonka, a w panelu pod małżonkiem bez daty ślubu jest skrót „+ data ślubu”, który otwiera formularz na tej sekcji. Test: `e2e/zasady.spec.ts` (zasada 10). (PR 33)
11. **Aplikacja otwiera się na zakładce Drzewo, w trybie „Całość”, z filtrem „Pokaż: Wszystkie rodziny”.** Widok zapamiętany w przeglądarce nie nadpisuje tego ustawienia (wcześniej kto raz kliknął inną zakładkę, już nigdy nie widział domyślnego widoku). Inny widok otwiera tylko jawny parametr w linku, np. `?widok=4`; przełączenie zakładki wpisuje go do adresu, więc odświeżenie strony zostaje w wybranym widoku. Test: `e2e/zasady.spec.ts` (zasada 11).
12. **W widoku „Całość” mężczyzna stoi po lewej, a jego żona po prawej, w tym samym rzędzie**, także gdy w danych żona jest wpisana pierwsza albo to ona urodziła się w rodzinie (wcześniej najstarsza para Wiewiórów stała jako Jadwiga, potem Jan). Linia rodu idzie po mężczyznach. Osoba z kilkoma małżonkami dalej stoi pośrodku. Test: `e2e/zasady.spec.ts` (zasada 12).
13. **W widoku „Całość” linie omijają podpisy pod osobami.** Rząd robi się wyższy, gdy pod kimś jest długi opis, a linia do dzieci biegnie zawsze pod najniższym podpisem rzędu; linia od samotnego rodzica zaczyna się pod jego podpisem, a nie przechodzi przez niego (wcześniej linie przecinały np. „Prababcia, matka Franka i Leona” i „Dziadek Franek, 3 razy żonaty”). Test: `e2e/zasady.spec.ts` (zasada 13).
14. **Mężczyzna stoi po lewej, a żona po prawej we wszystkich widokach**, nie tylko w „Całości”: w „Rodami” (także gdy to kobieta jest z rodu, a mąż wżenił się w rodzinę; ród nazywa się „Jan … i Jadwiga …”), w „Całości” z filtrem osoby („Paweł i dzieci”, „Rodzina Gosi”, „Dziadek Franek”, które teraz używają tego samego układu co „Wszystkie rodziny”) i w rzędzie rodziców w „Wokół osoby”. Rodowód i wachlarz już wcześniej stawiały ojca na górze i po lewej. Test: `e2e/zasady.spec.ts` (zasada 14).
15. **Panel osoby nie zasłania przycisków powiększenia.** Przyciski +, − i „Dopasuj do ekranu” są w lewym dolnym rogu drzewa, w jednej kapsule, każdy co najmniej 44×44 px (na komputerze w pionie, na telefonie w poziomie, nad wysuniętym panelem). Wcześniej na komputerze stały w pasku po prawej i po kliknięciu osoby przykrywał je panel, a na telefonie przykrywał je panel wysuwany od dołu. Test: `e2e/zasady.spec.ts` (zasada 15).
16. **Na kartach osób najbardziej widać imię, nazwisko i lata życia**, a nie inicjały, jak w MyHeritage, Ancestry i FamilySearch. W „Całości” i „Rodami” każda osoba to karta: pogrubione imię i nazwisko (co najmniej 16 px), pod nim lata „1864–1942” (co najmniej 15 px; „1893–?”, gdy nie znamy daty śmierci, „ur. 1980” u żyjących), niżej drobniej opis. Obrazek jest mały (40 px): zdjęcie albo spokojna sylwetka, nigdy duże litery. Pasek na górze karty mówi o płci (niebieski mężczyzna, różowy kobieta). Wcześniej dominowały kółka 76 px z dużymi inicjałami, a imię i nazwisko były drobne, lat nie było wcale. Wariant „imię” (`?karty=imie` w linku) zamiast obrazka pokazuje duże imię, a pod nim nazwisko i lata. Linie dalej biegną pod kartami, a mężczyzna stoi po lewej (zasady 12–14). Test: `e2e/zasady.spec.ts` (zasada 16).

</details>

<details>
<summary><b>Testy</b></summary>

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

</details>
