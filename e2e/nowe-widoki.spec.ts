import { expect, test } from '@playwright/test';
import { seed, type SeedPerson } from './helpers';

// Views added after the UI audit (2026-12): Pokrewieństwo (?widok=6), the fan in Rodowód
// and the "Do uzupełnienia" panel.

const blood = (...ids: string[]) => ids.map(id => ({ id, type: 'blood' as const }));
const married = (...ids: string[]) => ids.map(id => ({ id, type: 'married' as const }));

// Babcia Zofia has her husband Marian in the tree, but not as the father of their daughter Hanna.
const FAMILY: SeedPerson[] = [
  { id: 'jan', label: 'Jan Kowalski (Ty)', gender: 'male', spouses: married('ewa'), children: blood('ola') },
  { id: 'ewa', label: 'Ewa Kowalska', gender: 'female', spouses: married('jan'), parents: blood('hanna'), children: blood('ola') },
  { id: 'ola', label: 'Ola Kowalska', gender: 'female', parents: blood('jan', 'ewa') },
  { id: 'hanna', label: 'Hanna Nowak', gender: 'female', parents: blood('zofia'), children: blood('ewa') },
  { id: 'zofia', label: 'Zofia Nowak', gender: 'female', spouses: married('marian'), children: blood('hanna') },
  { id: 'marian', label: 'Marian Nowak', gender: 'male', spouses: married('zofia') },
];

test('Pokrewieństwo: nazwa relacji i nitka krewnych między dwiema osobami', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=6');
  await expect(page.getByRole('button', { name: 'Pokrewieństwo' })).toHaveAttribute('aria-pressed', 'true');
  // Jan has no parents, so the view starts from his daughter.
  await expect(page.getByLabel('Pierwsza osoba')).toHaveValue('ola');
  await page.getByLabel('Druga osoba').selectOption('zofia');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('prababcia');
  await expect(page.getByRole('region', { name: 'Po krwi' }).locator('.kin-card')).toHaveCount(4);

  await page.getByLabel('Druga osoba').selectOption('marian');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('rodzina przez małżeństwo');
  await page.getByRole('button', { name: 'Zamień osoby' }).click();
  await expect(page.getByLabel('Pierwsza osoba')).toHaveValue('marian');
});

test('Do uzupełnienia: podpowiedź łączy męża babci jako ojca i znika z listy', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=6');
  await page.getByRole('button', { name: /Do uzupełnienia/ }).click();
  const gaps = page.getByRole('complementary', { name: 'Do uzupełnienia' });
  const item = gaps.getByRole('listitem').filter({ hasText: 'Czy jej mąż, Marian Nowak, to też jej ojciec?' });
  await expect(item).toHaveCount(1);
  await item.getByRole('button', { name: 'Tak, połącz' }).click();
  await expect(item).toHaveCount(0);
  await gaps.getByRole('button', { name: 'Zamknij' }).click();
  // Now Marian is a blood relative of Ola.
  await page.getByLabel('Pierwsza osoba').selectOption('ola');
  await page.getByLabel('Druga osoba').selectOption('marian');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('pradziadek');
});

test('Rodowód jako wachlarz: puste miejsce otwiera osobę, której brakuje rodzica', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=3');
  await page.getByRole('button', { name: 'Wachlarz' }).click();
  await expect(page.locator('svg.fan')).toBeVisible();
  await expect(page.locator('svg.fan').getByRole('button', { name: 'Hanna Nowak', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dodaj ojca: Jan Kowalski (Ty)' }).click();
  await expect(page.getByRole('complementary', { name: 'Szczegóły osoby' }).getByRole('heading', { name: 'Jan Kowalski (Ty)' })).toBeVisible();
  // The choice is remembered.
  await page.reload();
  await expect(page.locator('svg.fan')).toBeVisible();
});

test('Oś życia: wiek wszystkich w wybranym roku', async ({ page }) => {
  await seed(page, FAMILY.map(p => (p.id === 'marian' ? { ...p, born: '1928' } : p.id === 'zofia' ? { ...p, born: '1940' } : p)));
  await page.goto('?widok=7');
  await expect(page.locator('.tl-row')).toHaveCount(2);
  await page.getByLabel('Rok').fill('1944');
  await expect(page.locator('.tl-answer')).toContainText('Powstanie Warszawskie');
  await expect(page.locator('.tl-answer')).toContainText('Marian 16 lat, Zofia 4 lata');
  await expect(page.getByText('Bez roku urodzenia: 4 osoby')).toBeVisible();
});

test('Wokół osoby jako klepsydra: przodkowie w górę, potomkowie w dół', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=4');
  await page.getByRole('button', { name: 'Klepsydra' }).click();
  await page.getByRole('region', { name: 'Wybrana osoba' }).waitFor();
  await page.getByRole('button', { name: /Ola Kowalska/ }).first().click();
  await expect(page.getByRole('region', { name: 'Rodzice' })).toContainText('Ewa Kowalska');
  await expect(page.getByRole('region', { name: 'Dziadkowie' })).toContainText('Hanna Nowak');
  await page.getByRole('region', { name: 'Rodzice' }).getByRole('button', { name: /Ewa Kowalska/ }).click();
  await expect(page.getByRole('region', { name: 'Wybrana osoba' })).toContainText('Ewa Kowalska');
  await expect(page.getByRole('region', { name: 'Dzieci' })).toContainText('Ola Kowalska');
});
