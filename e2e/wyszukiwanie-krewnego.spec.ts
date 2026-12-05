import { expect, test } from '@playwright/test';
import { openView, type SeedPerson } from './helpers';

// Older entries keep only a first name ("Marian"); typing the family surname
// must still find them when adding a relative.
const r = (...ids: string[]) => ids.map(id => ({ id, type: 'blood' as const }));
const WIEWIOROWIE: SeedPerson[] = [
  { id: 'franciszek', label: 'Franciszek Wiewióra', gender: 'male', children: r('marian', 'henryk') },
  { id: 'zona', label: 'Stanisława', gender: 'female', children: r('henryk') },
  { id: 'marian', label: 'Marian', gender: 'male', parents: r('franciszek'), siblings: r('henryk') },
  { id: 'henryk', label: 'Henryk (Heniek)', gender: 'male', parents: r('franciszek', 'zona'), siblings: r('marian') },
  { id: 'helena', label: 'Helena Wiewióra', gender: 'female' },
];

test('dodając dziecko Helenie, „wiewiora” znajduje Mariana zapisanego samym imieniem', async ({ page }) => {
  const v = await openView(page, WIEWIOROWIE);
  await v.search('Helena');
  await expect(v.focusName).toHaveText('Helena Wiewióra');
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Dodaj dziecko', exact: true }).click();
  await v.panel.getByRole('combobox', { name: 'Imię' }).fill('wiewiora');

  const options = v.panel.getByRole('listbox', { name: 'Osoby już w drzewie' }).getByRole('option');
  await expect(options.filter({ hasText: 'Marian' })).toHaveText('Marian Wiewióra');
  // Henryk already has two parents: shown, greyed out, with the reason.
  const henryk = options.filter({ hasText: 'Henryk' });
  await expect(henryk).toHaveAttribute('aria-disabled', 'true');
  await expect(henryk).toContainText('To dziecko ma już dwoje rodziców.');

  await options.filter({ hasText: 'Marian' }).click();
  await v.panel.getByRole('button', { name: 'Połącz' }).click();
  await expect(v.panelNames('child')).toHaveText(['Marian']);
});

// Rule 9 (README): like MyHeritage or FamilySearch, a name nobody in the tree has is added
// straight from the list, with the family surname, and linked at once; details come later.
test('zasada 9: brak osoby w wyszukiwarce → „Dodaj nową osobę” od razu dodaje i podpina dziecko', async ({ page }) => {
  const v = await openView(page, WIEWIOROWIE);
  await v.search('Helena');
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Dodaj dziecko', exact: true }).click();
  await v.panel.getByRole('combobox', { name: 'Imię' }).fill('Zofia');

  const add = v.panel.getByRole('option', { name: /Dodaj nową osobę: Zofia Wiewióra/ });
  await expect(add).toContainText('córka');
  await add.click();
  await expect(v.panelNames('child')).toHaveText(['Zofia Wiewióra']);

  const zofia = (await v.saved()).nodes!.find(n => n.label === 'Zofia Wiewióra') as SeedPerson & { firstName?: string; lastName?: string };
  expect(zofia).toMatchObject({ firstName: 'Zofia', lastName: 'Wiewióra', gender: 'female' });
  expect(zofia.parents).toEqual([{ id: 'helena', type: 'blood' }]);
});

test('zasada 9: małżonek spoza drzewa dodany klawiszem Enter, z przeciwną płcią', async ({ page }) => {
  const v = await openView(page, WIEWIOROWIE);
  await v.search('Helena');
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Dodaj małżonka', exact: true }).click();
  const box = v.panel.getByRole('combobox', { name: 'Imię' });
  await box.fill('Józef Zieliński');
  await expect(v.panel.getByRole('option', { name: /Dodaj nową osobę: Józef Zieliński/ })).toHaveAttribute('aria-selected', 'true');
  await box.press('Enter');
  await expect(v.panelNames('spouse')).toHaveText(['Józef Zieliński']);
  const jozef = (await v.saved()).nodes!.find(n => n.label === 'Józef Zieliński')!;
  expect(jozef.gender).toBe('male');
});
