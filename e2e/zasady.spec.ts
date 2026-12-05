import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { KOWALSCY, seed, type SeedPerson } from './helpers';

// Rules that came from bugs found earlier (see "Zasady" in README.md).
// Each test names its rule number from the README.

const r = (...ids: string[]) => ids.map(id => ({ id, type: 'blood' as const }));
const m = (...ids: string[]) => ids.map(id => ({ id, type: 'married' as const }));

// "Ty" is found by id, not by "(Ty)" in the name: since the name was split into
// first name and surname the label no longer carries the marker.
const ROAD = { birthPlace: { name: 'Lipowiec', lat: 53.4632, lon: 21.1369 }, residence: { name: 'Opacz', lat: 52.1044, lon: 21.1666 } };
const BEZ_TY: SeedPerson[] = [
  { id: 'adam', label: 'Adam Abacki', gender: 'male', ...ROAD } as SeedPerson,
  { id: 'pawel', label: 'Paweł Nowak', gender: 'male', spouses: m('ewa'), children: r('tosia'), ...ROAD } as SeedPerson,
  { id: 'ewa', label: 'Ewa Nowak', gender: 'female', spouses: m('pawel'), children: r('tosia') },
  { id: 'tosia', label: 'Tosia Nowak', gender: 'female', parents: r('pawel', 'ewa') },
  { id: 'babcia', label: 'Babcia Ewy', gender: 'female', children: r('ewa') },
];
BEZ_TY[2].parents = r('babcia');

test.describe('zasada 2: widoki otwierają się na „Ty”, także gdy w nazwie nie ma „(Ty)”', () => {
  test('Wokół osoby', async ({ page }) => {
    await seed(page, BEZ_TY);
    await page.goto('?widok=4');
    await expect(page.locator('article.ff-focus h2')).toHaveText('Paweł Nowak');
  });

  test('Mapa', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seed(page, BEZ_TY);
    await page.goto('?widok=5');
    await expect(page.getByLabel('Osoba')).toHaveValue('pawel');
  });

  test('Rodowód: dziecko „Ty”, gdy „Ty” nie ma wpisanych rodziców', async ({ page }) => {
    await seed(page, BEZ_TY);
    await page.goto('?widok=3');
    const first = page.locator('.ped-box').filter({ has: page.locator('.ped-no', { hasText: /^1$/ }) });
    await expect(first).toContainText('Tosia Nowak');
  });
});

test('zasada 3: lista miejsc na Mapie nie pokazuje „brak na mapie” po ponownym wczytaniu drzewa', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, BEZ_TY);
  await page.goto('?widok=5');
  const steps = page.getByRole('complementary', { name: 'Kolejne miejsca' }).getByRole('listitem');
  await expect(steps).toHaveText([/Lipowiec\s*urodzenie/, /Opacz\s*obecnie/]);

  // Saving without changes fetches the tree again (new objects, the same road).
  await page.getByRole('button', { name: 'Edytuj miejsca' }).click();
  const panel = page.getByRole('complementary', { name: 'Szczegóły osoby' });
  await panel.getByRole('button', { name: 'Zapisz' }).click();
  await panel.getByRole('button', { name: 'Zamknij' }).click();
  await expect(steps).toHaveText([/Lipowiec\s*urodzenie/, /Opacz\s*obecnie/]);
  await expect(page.getByText('brak na mapie')).toHaveCount(0);
});

test('zasada 4: w widoku całego drzewa każda osoba jest raz, także rodzic kogoś, kto wżenił się w rodzinę', async ({ page }) => {
  // The real tree with Halina added as the mother of Jacek, who married into the family.
  const raw = JSON.parse(readFileSync(join(__dirname, '../worker/seed.json'), 'utf8')).people;
  const people = (Array.isArray(raw) ? raw : Object.values(raw)) as SeedPerson[];
  const family = people.map(p => (p.id === 'jacek' ? { ...p, parents: [...(p.parents || []), ...r('halina')] } : p));
  family.push({ id: 'halina', label: 'Halina', gender: 'female', children: r('jacek') });
  await seed(page, family);
  await page.goto('?widok=1');
  await expect(page.getByRole('img', { name: 'Halina', exact: true })).toHaveCount(1);
  // One card per person: as many portraits as people (two different Marzenas share a name, so count, not names).
  await expect(page.locator('img[alt]:not([alt=""])')).toHaveCount(family.length);
});

const VIEWS = ['2', '1', '4', '3', '6', '7', '5'];
test.describe('zasada 5: na telefonie nic nie wystaje poza ekran w bok', () => {
  for (const id of VIEWS) {
    test(`widok ${id}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'tylko telefon');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`?widok=${id}`);
      await expect(page.locator('header.header')).toBeVisible();
      await page.waitForTimeout(300);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(wide).toBeLessThanOrEqual(1);
    });
  }
});

test.describe('zasada 10: pola ślubu i pochówku widać od razu', () => {
  const PARA: SeedPerson[] = [
    { id: 'pawel', label: 'Paweł Nowak', gender: 'male', spouses: m('ewa') },
    { id: 'ewa', label: 'Ewa Nowak', gender: 'female', spouses: m('pawel') },
  ];

  test('miejsce pochówku jest w formularzu także u osoby nieoznaczonej jako zmarła', async ({ page }) => {
    await seed(page, PARA);
    await page.goto('?widok=4');
    await page.locator('article.ff-focus').getByRole('button', { name: /Edytuj lub dodaj krewnych|Pokaż szczegóły/ }).click();
    const panel = page.getByRole('complementary', { name: 'Szczegóły osoby' });
    await panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await expect(panel.getByLabel('Osoba nie żyje')).not.toBeChecked();
    await expect(panel.getByLabel('Miejsce pochówku (cmentarz)')).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'Miejsce śmierci', exact: true })).toBeVisible();
    await expect(panel.getByRole('group', { name: 'Ślub z: Ewa Nowak' })).toBeVisible();
  });

  test('„+ data ślubu” pod małżonkiem otwiera formularz na sekcji ślubu', async ({ page }) => {
    await seed(page, PARA);
    await page.goto('?widok=4');
    await page.locator('article.ff-focus').getByRole('button', { name: /Edytuj lub dodaj krewnych|Pokaż szczegóły/ }).click();
    const panel = page.getByRole('complementary', { name: 'Szczegóły osoby' });
    await panel.getByRole('button', { name: '+ data ślubu' }).click();
    const group = panel.getByRole('group', { name: 'Ślub z: Ewa Nowak' });
    await expect(group).toBeInViewport();
    await group.getByLabel('Ślub z: Ewa Nowak: rok').selectOption('1990');
    await panel.getByRole('button', { name: 'Zapisz' }).click();
    await expect(panel.getByText('ślub 1990')).toBeVisible();
    await expect(panel.getByRole('button', { name: '+ data ślubu' })).toHaveCount(0);
  });
});

test.describe('zasada 11: aplikacja otwiera się na Drzewie, w trybie „Całość”, z filtrem „Wszystkie rodziny”', () => {
  const RODZINA: SeedPerson[] = [
    { id: 'pawel', label: 'Paweł Nowak', gender: 'male', spouses: m('ewa'), children: r('tosia') },
    { id: 'ewa', label: 'Ewa Nowak', gender: 'female', spouses: m('pawel'), children: r('tosia') },
    { id: 'tosia', label: 'Tosia Nowak', gender: 'female', parents: r('pawel', 'ewa') },
  ];
  const expectDefault = async (page: import('@playwright/test').Page) => {
    await expect(page.getByRole('navigation', { name: 'Widok drzewa' }).getByRole('button', { name: 'Drzewo' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('group', { name: 'Układ drzewa' }).getByRole('button', { name: 'Całość' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Wszystkie rodziny' })).toHaveAttribute('aria-pressed', 'true');
  };

  test('pierwsza wizyta bez parametrów', async ({ page }) => {
    await seed(page, RODZINA);
    await page.goto('./');
    await expectDefault(page);
  });

  test('widok zapamiętany w przeglądarce nie nadpisuje domyślnego', async ({ page }) => {
    await seed(page, RODZINA);
    await page.addInitScript(() => localStorage.setItem('drzewo.widok', '4'));
    await page.goto('./');
    await expectDefault(page);
  });

  test('jawny ?widok w linku dalej działa, a po przełączeniu odświeżenie zostaje w wybranym widoku', async ({ page }) => {
    await seed(page, RODZINA);
    await page.goto('?widok=2');
    const tabs = page.getByRole('navigation', { name: 'Widok drzewa' });
    await expect(page.getByRole('group', { name: 'Układ drzewa' }).getByRole('button', { name: 'Rodami' })).toHaveAttribute('aria-pressed', 'true');
    await tabs.getByRole('button', { name: 'Rodowód' }).click();
    await expect(page).toHaveURL(/widok=3/);
    await page.reload();
    await expect(tabs.getByRole('button', { name: 'Rodowód' })).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('zasada 12: w widoku „Całość” mężczyzna stoi po lewej, żona po prawej', () => {
  // Wife written first in the data and a daughter born into the family married to a man from outside.
  const RODZINA: SeedPerson[] = [
    { id: 'jadwiga', label: 'Jadwiga Wiewióra', gender: 'female', spouses: m('jan'), children: r('zofia', 'piotr') },
    { id: 'jan', label: 'Jan Wiewióra', gender: 'male', spouses: m('jadwiga'), children: r('zofia', 'piotr') },
    { id: 'zofia', label: 'Zofia Wiewióra', gender: 'female', parents: r('jan', 'jadwiga'), spouses: m('adam') },
    { id: 'adam', label: 'Adam Nowak', gender: 'male', spouses: m('zofia') },
    { id: 'piotr', label: 'Piotr Wiewióra', gender: 'male', parents: r('jan', 'jadwiga') },
  ];
  test('najstarszy mężczyzna z lewej, jego żona z prawej w tym samym rzędzie; tak samo w każdej parze', async ({ page }) => {
    await seed(page, RODZINA);
    await page.goto('?widok=1');
    // Rows settle once the web fonts are in (cards are measured again then).
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const box = async (name: string) => (await page.getByRole('img', { name, exact: true }).boundingBox())!;
    const [jan, jadwiga, adam, zofia] = [await box('Jan Wiewióra'), await box('Jadwiga Wiewióra'), await box('Adam Nowak'), await box('Zofia Wiewióra')];
    expect(jan.x).toBeLessThan(jadwiga.x);
    expect(Math.abs(jan.y - jadwiga.y)).toBeLessThan(2);
    expect(adam.x).toBeLessThan(zofia.x);
    expect(Math.abs(adam.y - zofia.y)).toBeLessThan(2);
  });
});

test.describe('zasada 13: w widoku „Całość” linie nie przechodzą przez podpisy pod osobami', () => {
  const LONG = 'Prababcia, matka Franka i Leona, najstarsza znana z tej gałęzi rodziny';
  const RODZINA: SeedPerson[] = [
    { id: 'walenty', label: 'Walenty Wiewióra', gender: 'male', role: 'Pradziadek, ojciec Franka i Leona', spouses: m('agnieszka'), children: r('franek', 'leon', 'kasia') },
    { id: 'agnieszka', label: 'Agnieszka Wiewióra', gender: 'female', role: LONG, spouses: m('walenty'), children: r('franek', 'leon', 'kasia') },
    { id: 'franek', label: 'Franciszek Wiewióra', gender: 'male', role: 'Dziadek Franek, 3 razy żonaty (1922, 1951, ??)', parents: r('walenty', 'agnieszka'), children: r('henryk') },
    { id: 'henryk', label: 'Henryk', gender: 'male', parents: r('franek') },
    { id: 'leon', label: 'Leon Wiewióra', gender: 'male', parents: r('walenty', 'agnieszka') },
    { id: 'kasia', label: 'Katarzyna Wiewióra', gender: 'female', parents: r('walenty', 'agnieszka') },
  ];
  test('żadna linia nie przecina imienia ani opisu', async ({ page }) => {
    await seed(page, RODZINA);
    await page.goto('?widok=1');
    await expect(page.getByRole('img', { name: 'Henryk', exact: true })).toBeVisible();
    // Let the rows settle after the captions are measured.
    await page.waitForTimeout(300);
    const hits = await page.evaluate(() => {
      const captions = [...document.querySelectorAll<HTMLElement>('.tree-node > div > div:not(:first-child)')].map(el => ({
        text: el.textContent,
        r: el.getBoundingClientRect(),
      }));
      const out: string[] = [];
      document.querySelectorAll('.alt-scroll svg line').forEach(line => {
        const l = line.getBoundingClientRect();
        for (const c of captions) {
          const pad = 1;
          if (l.right > c.r.left + pad && l.left < c.r.right - pad && l.bottom > c.r.top + pad && l.top < c.r.bottom - pad) out.push(c.text || '');
        }
      });
      return out;
    });
    expect(hits).toEqual([]);
  });
});

test.describe('zasada 14: mężczyzna stoi po lewej, żona po prawej we wszystkich widokach', () => {
  // Wives written first in the data; Hania was born into the family and married Jacek from outside.
  const RODZINA: SeedPerson[] = [
    { id: 'jadwiga', label: 'Jadwiga Wiewióra', gender: 'female', spouses: m('jan'), children: r('hania') },
    { id: 'jan', label: 'Jan Wiewióra', gender: 'male', spouses: m('jadwiga'), children: r('hania') },
    { id: 'hania', label: 'Hanna Wiewióra', gender: 'female', parents: r('jadwiga', 'jan'), spouses: m('jacek'), children: r('gosia') },
    { id: 'jacek', label: 'Jacek Kujawski', gender: 'male', spouses: m('hania'), children: r('gosia') },
    { id: 'gosia', label: 'Gosia Kujawska', gender: 'female', parents: r('hania', 'jacek') },
  ];
  const centerX = async (page: import('@playwright/test').Page, name: string) => {
    // The innermost element in the drawing whose text starts with the name (not the family picker).
    const el = page.locator('main :not(option)', { hasText: new RegExp(`^${name}`) }).filter({ hasNot: page.locator('*', { hasText: new RegExp(`^${name}`) }) }).first();
    const b = (await el.boundingBox())!;
    return b.x + b.width / 2;
  };
  const leftOf = async (page: import('@playwright/test').Page, man: string, woman: string) =>
    expect(await centerX(page, man)).toBeLessThan(await centerX(page, woman));

  test('Rodami: także kobieta z rodu stoi na prawo od męża; ród nazwany „Jan … i Jadwiga …”', async ({ page }) => {
    await seed(page, RODZINA);
    await page.goto('?widok=2');
    await expect(page.getByLabel('Ród').locator('option', { hasText: 'Jan Wiewióra i Jadwiga Wiewióra' })).toHaveCount(1);
    await leftOf(page, 'Jan Wiewióra', 'Jadwiga Wiewióra');
    await leftOf(page, 'Jacek Kujawski', 'Hanna Wiewióra');
  });

  test('Całość z filtrem osoby („Rodzina Gosi”)', async ({ page }) => {
    await seed(page, RODZINA);
    await page.goto('?widok=1');
    await page.getByRole('button', { name: 'Rodzina Gosi' }).click();
    await leftOf(page, 'Jacek Kujawski', 'Hanna Wiewióra');
    await leftOf(page, 'Jan Wiewióra', 'Jadwiga Wiewióra');
  });

  test('Wokół osoby: ojciec przed matką w rzędzie rodziców', async ({ page }) => {
    await seed(page, RODZINA);
    await page.addInitScript(() => localStorage.setItem('drzewo.wokol', 'gosia'));
    await page.goto('?widok=4');
    const parents = page.getByRole('region', { name: 'Rodzice' }).getByRole('button');
    await expect(parents.first()).toHaveAccessibleName(/Jacek Kujawski/);
    await expect(parents.nth(1)).toHaveAccessibleName(/Hanna Wiewióra/);
  });
});

test.describe('zasada 15: panel osoby nie zasłania przycisków powiększenia', () => {
  for (const v of [{ id: 1, name: 'Całość' }, { id: 2, name: 'Rodami' }]) {
    test(`${v.name}: po kliknięciu osoby +, − i „Dopasuj” są widoczne w lewym dolnym rogu`, async ({ page }) => {
      await seed(page, KOWALSCY);
      await page.goto(`?widok=${v.id}`);
      await page.locator('.alt-scroll').getByText('Ola Kowalska').first().click();
      await expect(page.locator('.person-panel')).toBeVisible();

      const zoom = page.getByRole('group', { name: 'Powiększenie drzewa' });
      for (const name of ['Powiększ', 'Pomniejsz', 'Dopasuj do ekranu']) {
        const button = zoom.getByRole('button', { name });
        const box = (await button.boundingBox())!;
        // Big enough to hit with a finger.
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        // Nothing (the panel above all) lies on top of the button.
        const onTop = await button.evaluate(el => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
        expect(onTop, `${name} zasłonięty`).toBe(true);
      }

      // At the left edge of the screen (the panel opens on the right or from the bottom), below the toolbar.
      const box = (await zoom.boundingBox())!;
      expect(box.x).toBeLessThan(24);
      const toolbar = (await page.locator('.alt-toolbar').boundingBox())!;
      expect(box.y).toBeGreaterThan(toolbar.y + toolbar.height);

      // And they still work while the panel is open.
      const level = zoom.locator('span');
      const before = await level.textContent();
      await zoom.getByRole('button', { name: 'Powiększ' }).click();
      await expect(level).not.toHaveText(before!);
    });
  }
});

test.describe('zasada 16: na kartach osób najbardziej widać imię, nazwisko i lata życia, a nie inicjały', () => {
  const RODZINA: SeedPerson[] = [
    { id: 'walenty', label: 'Walenty Wiewióra', gender: 'male', born: '1864', died: '1942-01-15', deceased: true, role: 'Pradziadek', spouses: m('agnieszka'), children: r('franek') } as SeedPerson,
    { id: 'agnieszka', label: 'Agnieszka Wiewióra', gender: 'female', born: '1864', died: '1964', deceased: true, spouses: m('walenty'), children: r('franek') } as SeedPerson,
    { id: 'franek', label: 'Franciszek Wiewióra', gender: 'male', born: '1893-08-10', parents: r('walenty', 'agnieszka'), deceased: true } as SeedPerson,
  ];
  const card = (page: import('@playwright/test').Page, name: string) => page.locator('.pcard-wrap', { hasText: name });
  const px = (loc: import('@playwright/test').Locator) => loc.evaluate(el => parseFloat(getComputedStyle(el).fontSize));

  for (const v of [{ name: 'Całość', widok: '1' }, { name: 'Rodami', widok: '2' }]) {
    test(`${v.name}: pogrubione imię i nazwisko, lata „1864–1942”, mały obrazek bez inicjałów, kolor płci`, async ({ page }) => {
      await seed(page, RODZINA);
      await page.goto(`?widok=${v.widok}`);
      const walenty = card(page, 'Walenty Wiewióra');
      await expect(walenty.locator('.pcard-name')).toHaveText('Walenty Wiewióra †');
      await expect(walenty.locator('.pcard-years')).toHaveText('1864–1942');
      await expect(card(page, 'Franciszek Wiewióra').locator('.pcard-years')).toHaveText('1893–?');
      // The name and the years are the biggest text on the card…
      expect(await px(walenty.locator('.pcard-name'))).toBeGreaterThanOrEqual(16);
      expect(await px(walenty.locator('.pcard-years'))).toBeGreaterThanOrEqual(15);
      expect(await px(walenty.locator('.pcard-role'))).toBeLessThan(await px(walenty.locator('.pcard-name')));
      // …the picture is small (it used to be a 76 px disc with big initials) and has no letters in it.
      const img = walenty.locator('img');
      expect((await img.boundingBox())!.width).toBeLessThanOrEqual(44);
      expect(await img.getAttribute('src')).not.toContain(encodeURIComponent('<text'));
      // Man and woman have different colour bars.
      const bar = (name: string) => card(page, name).locator('.pcard').evaluate(el => getComputedStyle(el).borderTopColor);
      expect(await bar('Walenty Wiewióra')).not.toBe(await bar('Agnieszka Wiewióra'));
    });
  }

  test('wariant „imię” (?karty=imie): bez obrazka, imię jest nagłówkiem karty, pod nim nazwisko i lata', async ({ page }) => {
    await seed(page, RODZINA);
    await page.goto('?widok=1&karty=imie');
    const walenty = card(page, 'Walenty');
    await expect(walenty.locator('img')).toHaveCount(0);
    await expect(walenty.locator('.pcard-first')).toHaveText('Walenty');
    expect(await px(walenty.locator('.pcard-first'))).toBeGreaterThanOrEqual(20);
    await expect(walenty.locator('.pcard-name')).toHaveText('Wiewióra †');
    await expect(walenty.locator('.pcard-years')).toHaveText('1864–1942');
    // The headline still names the whole person for screen readers.
    await expect(page.getByRole('img', { name: 'Walenty Wiewióra', exact: true })).toBeVisible();
    // Switching tabs keeps the variant in the address.
    await page.getByRole('button', { name: 'Rodami' }).click();
    await expect(page).toHaveURL(/karty=imie/);
    await expect(card(page, 'Walenty').locator('.pcard-first')).toHaveText('Walenty');
  });
});
