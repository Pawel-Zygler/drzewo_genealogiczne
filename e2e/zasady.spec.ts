import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { seed, type SeedPerson } from './helpers';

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
