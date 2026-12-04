import { expect, test, type Locator, type Page } from '@playwright/test';
import { KOWALSCY, seed, type SeedPerson } from './helpers';

// Version 5: the map of the places a person lived in, and the place fields in the person panel.
// The place search (OpenStreetMap) is answered by the test, so nothing leaves the machine.

const ROAD = {
  birthPlace: { name: 'Lipowiec', lat: 53.4632, lon: 21.1369 },
  stops: [
    { name: 'Szczytno', lat: 53.5626, lon: 20.9875 },
    { name: 'Londyn', lat: 51.5074, lon: -0.1278 },
  ],
  residence: { name: 'Opacz', lat: 52.1044, lon: 21.1666 },
};
const FAMILY = KOWALSCY.map(p => (p.id === 'jan' ? ({ ...p, ...ROAD } as SeedPerson) : p));

const FOUND: Record<string, unknown[]> = {
  Lipowiec: [
    { name: 'Lipowiec', lat: '53.4632', lon: '21.1369', address: { municipality: 'gmina Szczytno', county: 'powiat szczycieński', state: 'województwo warmińsko-mazurskie', country_code: 'pl' } },
    { name: 'Lipowiec', lat: '50.60', lon: '22.85', address: { county: 'powiat zamojski', state: 'województwo lubelskie', country_code: 'pl' } },
  ],
  Opacz: [{ name: 'Opacz', lat: '52.1044', lon: '21.1666', address: { municipality: 'gmina Konstancin-Jeziorna', county: 'powiat piaseczyński', country_code: 'pl' } }],
};

async function mockSearch(page: Page) {
  const asked: string[] = [];
  await page.route('**/nominatim.openstreetmap.org/**', route => {
    const q = new URL(route.request().url()).searchParams.get('q') || '';
    asked.push(q);
    return route.fulfill({ json: FOUND[q] || [] });
  });
  return asked;
}

const steps = (page: Page) => page.getByRole('complementary', { name: 'Kolejne miejsca' });
const status = (page: Page) => page.locator('.map-status');
const field = (form: Locator, name: string) => form.getByRole('textbox', { name, exact: true });
const panel = (page: Page) => page.getByRole('complementary', { name: 'Szczegóły osoby' });

test('droga osoby: punkt jedzie przez wszystkie miejsca i kończy w obecnym', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=5');
  await expect(page.getByRole('button', { name: 'Mapa' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Osoba')).toHaveValue('jan');
  await expect(steps(page).getByRole('listitem')).toHaveText([/1\s*Lipowiec\s*urodzenie/, /2\s*Szczytno\s*przystanek/, /3\s*Londyn\s*przystanek/, /4\s*Opacz\s*obecnie/]);
  await expect(page.locator('.map-land path').first()).toBeAttached();

  // The trip plays by itself: on the way first, then standing in the current home.
  await expect(status(page)).toHaveText(/^W drodze: /);
  await expect(status(page)).toHaveText('Obecnie: Opacz', { timeout: 30_000 });
  await expect(steps(page).locator('li.here')).toHaveText(/Opacz/);
  await expect(page.getByRole('button', { name: 'Odtwórz' })).toBeVisible();
  // London is abroad and still on the picture.
  const box = (await page.locator('.map-svg').boundingBox())!;
  const marks = await page.locator('.map-mark').evaluateAll(els => els.map(e => +e.getAttribute('cx')!));
  expect(marks).toHaveLength(4);
  for (const x of marks) {
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(box.width);
  }
});

test('pauza, wybór miejsca z listy i odtworzenie od początku', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=5');
  await page.getByRole('button', { name: 'Pauza' }).click();
  await steps(page).getByRole('button', { name: /Londyn/ }).click();
  await expect(status(page)).toHaveText('Przystanek: Londyn');
  await expect(steps(page).locator('li.here')).toHaveText(/Londyn/);
  await expect(steps(page).locator('li.seen')).toHaveCount(2);

  await page.getByRole('button', { name: 'Od początku' }).click();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
  await expect(status(page)).toHaveText(/Urodzenie: Lipowiec|W drodze: Lipowiec → Szczytno/);
});

test('bez animacji (ograniczony ruch w systemie) od razu widać całą drogę', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, FAMILY);
  await page.goto('?widok=5');
  await expect(status(page)).toHaveText('Obecnie: Opacz');
  await expect(page.locator('.map-trail')).toBeAttached();
});

test('osoba bez miejsc: zachęta do wpisania, potem droga na mapie', async ({ page }) => {
  const asked = await mockSearch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, KOWALSCY);
  await page.goto('?widok=5');
  await expect(page.getByRole('heading', { name: 'Jan Kowalski (Ty) nie ma jeszcze miejsc na mapie' })).toBeVisible();

  await page.getByRole('button', { name: 'Wpisz miejsca' }).click();
  const form = panel(page);
  await field(form, 'Miejsce urodzenia').fill('Lipowiec');
  await field(form, 'Miejsce urodzenia').blur();
  await expect(form.getByText('Na mapie: gmina Szczytno, powiat szczycieński, woj. warmińsko-mazurskie')).toBeVisible();
  // Several villages share the name: the other one can be picked.
  await expect(form.getByLabel('Miejsce urodzenia: które miejsce').locator('option')).toHaveCount(2);

  await form.getByRole('button', { name: 'Dodaj przystanek po drodze' }).click();
  await field(form, 'Przystanek 1').fill('Londyn');
  await form.getByRole('button', { name: 'Dodaj przystanek po drodze' }).click();
  await field(form, 'Przystanek 2').fill('Wieś Której Nie Ma');
  // Saved straight after typing: the missing points are looked up before saving.
  await field(form, 'Obecne miejsce zamieszkania').fill('Opacz');
  await form.getByRole('button', { name: 'Zapisz' }).click();

  await expect(form.getByRole('heading', { name: 'Miejsca' })).toBeVisible();
  await expect(form.locator('.places-summary li')).toHaveText([/Lipowiec\s*urodzenie/, /Londyn\s*przystanek/, /Wieś Której Nie Ma\s*przystanek · brak na mapie/, /Opacz\s*obecnie/]);
  await form.getByRole('button', { name: 'Zamknij' }).click();

  await expect(status(page)).toHaveText('Obecnie: Opacz');
  await expect(steps(page).getByRole('listitem')).toHaveCount(4);
  await expect(steps(page).getByRole('button', { name: /Wieś Której Nie Ma/ })).toBeDisabled();
  await expect(page.locator('.map-mark')).toHaveCount(3);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('drzewo.nodes.v1')!).find((p: { id: string }) => p.id === 'jan'));
  expect(saved.birthPlace).toEqual({ name: 'Lipowiec', lat: 53.4632, lon: 21.1369 });
  expect(saved.stops).toEqual([{ name: 'Londyn', lat: 51.5074, lon: -0.1278 }, { name: 'Wieś Której Nie Ma' }]);
  expect(saved.residence).toEqual({ name: 'Opacz', lat: 52.1044, lon: 21.1666 });
  // One question per name, none per keystroke.
  expect(asked.filter(q => q === 'Lipowiec')).toHaveLength(1);
});

test('przystanki można przestawiać i usuwać, a wyczyszczone miejsca znikają', async ({ page }) => {
  await mockSearch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, FAMILY);
  await page.goto('?widok=5');
  await page.getByRole('button', { name: 'Edytuj miejsca' }).click();
  const form = panel(page);
  await expect(field(form, 'Przystanek 1')).toHaveValue('Szczytno');
  await form.getByRole('button', { name: 'Przystanek 1: później' }).click();
  await expect(field(form, 'Przystanek 1')).toHaveValue('Londyn');
  await form.getByRole('button', { name: 'Usuń przystanek 2' }).click();
  await field(form, 'Obecne miejsce zamieszkania').fill('');
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await form.getByRole('button', { name: 'Zamknij' }).click();

  await expect(steps(page).getByRole('listitem')).toHaveText([/Lipowiec/, /Londyn/]);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('drzewo.nodes.v1')!).find((p: { id: string }) => p.id === 'jan'));
  expect(saved.stops).toEqual([{ name: 'Londyn', lat: 51.5074, lon: -0.1278 }]);
  expect('residence' in saved).toBe(false);
});

test('inna osoba z listy pokazuje swoją drogę', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const family = FAMILY.map(p => (p.id === 'ola' ? ({ ...p, birthPlace: ROAD.residence, residence: { name: 'Olsztyn', lat: 53.7784, lon: 20.4801 } } as SeedPerson) : p));
  await seed(page, family);
  await page.goto('?widok=5');
  await page.getByLabel('Osoba').selectOption({ label: 'Ola Kowalska' });
  await expect(status(page)).toHaveText('Obecnie: Olsztyn');
  await expect(steps(page).getByRole('listitem')).toHaveText([/Opacz\s*urodzenie/, /Olsztyn\s*obecnie/]);
  await expect(page.getByLabel('Osoba').locator('option', { hasText: 'Anna Kowalska' })).toHaveText('Anna Kowalska (brak miejsc)');
});

test('miejsca widać w panelu osoby także w innych widokach', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=4');
  await page.locator('article.ff-focus').getByRole('button', { name: /Edytuj lub dodaj krewnych|Pokaż szczegóły/ }).click();
  await expect(panel(page).locator('.places-summary li')).toHaveText([/Lipowiec\s*urodzenie/, /Szczytno/, /Londyn/, /Opacz\s*obecnie/]);
});
