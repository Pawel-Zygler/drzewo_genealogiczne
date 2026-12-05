import { expect, test, type Page } from '@playwright/test';
import { seed, type SeedPerson, fillName } from './helpers';

// Drzewo by family (?widok=2). It opens on the family of "Ty", one family at a time,
// so a person added or connected in another family must bring that family onto the board.

const blood = (...ids: string[]) => ids.map(id => ({ id, type: 'blood' as const }));
const married = (...ids: string[]) => ids.map(id => ({ id, type: 'married' as const }));

// The bigger family (shown first on a phone) and the smaller one that Jan married into.
// Jan (Ty) has no parents in the tree, like someone who married in.
const FAMILY: SeedPerson[] = [
  { id: 'adam', label: 'Adam Duży', gender: 'male', spouses: married('ewa'), children: blood('k1', 'k2', 'k3') },
  { id: 'ewa', label: 'Ewa Duża', gender: 'female', spouses: married('adam'), children: blood('k1', 'k2', 'k3') },
  { id: 'k1', label: 'Kuba Duży', gender: 'male', parents: blood('adam', 'ewa') },
  { id: 'k2', label: 'Kasia Duża', gender: 'female', parents: blood('adam', 'ewa') },
  { id: 'k3', label: 'Karol Duży', gender: 'male', parents: blood('adam', 'ewa') },
  { id: 'stefan', label: 'Stefan Mały', gender: 'male', spouses: married('stefania'), children: blood('anna') },
  { id: 'stefania', label: 'Stefania Mała', gender: 'female', spouses: married('stefan'), children: blood('anna') },
  { id: 'anna', label: 'Anna Kowalska', gender: 'female', parents: blood('stefan', 'stefania'), spouses: married('jan') },
  { id: 'jan', label: 'Jan Kowalski (Ty)', gender: 'male', spouses: married('anna') },
];

const node = (page: Page, label: string) => page.locator('.chalk-node', { hasText: label });
const panel = (page: Page) => page.getByRole('complementary', { name: 'Szczegóły osoby' });

test('nowa osoba z rodzicem z innego rodu pojawia się na tablicy pod tym rodzicem', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=2');
  // Opens on the family of "Ty".
  await expect(node(page, 'Jan Kowalski (Ty)')).toHaveCount(1);

  await page.getByRole('button', { name: 'Dodaj osobę' }).click();
  await fillName(panel(page), 'Test Osoba');
  await panel(page).getByRole('button', { name: 'Dodaj osobę' }).click();
  // The new person is on the board straight away, even before they have relatives.
  await expect(node(page, 'Test Osoba')).toHaveCount(1);

  await panel(page).getByRole('button', { name: 'Dodaj rodzica', exact: true }).click();
  await panel(page).getByRole('combobox', { name: 'Imię' }).fill('Jan');
  await panel(page).getByRole('option', { name: 'Jan Kowalski (Ty)', exact: true }).click();
  await panel(page).getByRole('button', { name: 'Połącz' }).click();
  await panel(page).getByRole('button', { name: 'Zamknij' }).click();
  await expect(panel(page)).toBeHidden();

  // Drawn in Jan and Anna's family chart, one row below Jan.
  await expect(node(page, 'Jan Kowalski (Ty)')).toHaveCount(1);
  await expect(node(page, 'Test Osoba')).toHaveCount(1);
  await expect(node(page, 'Stefan Mały')).toHaveCount(1);
  const top = async (label: string) => node(page, label).evaluate(el => parseFloat((el as HTMLElement).style.top));
  expect(await top('Test Osoba')).toBeGreaterThan(await top('Jan Kowalski (Ty)'));
  await expect(page.getByText('Pozostali')).toHaveCount(0);
});

test('przycisk zamknięcia panelu jest duży (min. 44 px)', async ({ page }) => {
  await seed(page, FAMILY);
  await page.goto('?widok=2');
  await node(page, 'Anna Kowalska').click();
  const close = panel(page).getByRole('button', { name: 'Zamknij' });
  const box = (await close.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(panel(page)).toBeHidden();
});
