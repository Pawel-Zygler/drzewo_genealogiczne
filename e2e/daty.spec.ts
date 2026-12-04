import { expect, test } from '@playwright/test';
import { KOWALSCY, openView, setDate, type SeedPerson } from './helpers';

// Birth and death in the edit form: day, month and year from lists (the year alone is enough).

test('data z list: dzień, miesiąc, rok; wystarczy sam rok', async ({ page }) => {
  const v = await openView(page, KOWALSCY);
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  // Day and month wait for the year (and month) so nothing half-done is saved.
  await expect(v.panel.getByLabel('Urodzenie: miesiąc')).toBeDisabled();
  await expect(v.panel.getByLabel('Urodzenie: dzień')).toBeDisabled();
  await setDate(v.panel, 'Urodzenie', '1936-05-12');
  await setDate(v.panel, 'Śmierć', '2010');
  await v.panel.getByRole('button', { name: 'Zapisz' }).click();
  await expect(v.panel.getByText('ur. 12 maja 1936 · zm. 2010')).toBeVisible();
  expect((await v.saved()).nodes!.find(n => n.id === 'jan')).toMatchObject({ born: '1936-05-12', died: '2010' });

  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  await expect(v.panel.getByLabel('Urodzenie: rok')).toHaveValue('1936');
  await expect(v.panel.getByLabel('Urodzenie: miesiąc')).toHaveValue('5');
  await expect(v.panel.getByLabel('Urodzenie: dzień')).toHaveValue('12');
  // Only real days are offered: February 1900 has 28.
  await setDate(v.panel, 'Urodzenie', '1900-02');
  await expect(v.panel.getByLabel('Urodzenie: dzień').locator('option')).toHaveCount(29);
  await v.panel.getByRole('button', { name: 'Wyczyść' }).first().click();
  await expect(v.panel.getByLabel('Urodzenie: rok')).toHaveValue('');
});

test('lata w liście kończą się na bieżącym roku', async ({ page }) => {
  const v = await openView(page, KOWALSCY);
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  const years = v.panel.getByLabel('Śmierć: rok').locator('option');
  await expect(years.nth(1)).toHaveText(String(new Date().getFullYear()));
});

test('stary wpis tekstem jest zachowany, a znany zapis daty zamienia się w datę', async ({ page }) => {
  const family: SeedPerson[] = KOWALSCY.map(p =>
    p.id === 'jan' ? { ...p, born: 'około 1900' } as SeedPerson : p.id === 'anna' ? { ...p, born: '10 lipiec 2024' } as SeedPerson : p,
  );
  const v = await openView(page, family);
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  await expect(v.panel.getByText('Wcześniej wpisano: „około 1900”')).toBeVisible();
  await v.panel.getByRole('button', { name: 'Zapisz' }).click();
  expect((await v.saved()).nodes!.find(n => n.id === 'jan')).toMatchObject({ born: 'około 1900' });
  await v.closePanel();

  await v.goTo('żona', 'Anna Kowalska');
  await expect(v.focus).toContainText('ur. 10 lipca 2024');
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  await expect(v.panel.getByLabel('Urodzenie: rok')).toHaveValue('2024');
  await expect(v.panel.getByLabel('Urodzenie: miesiąc')).toHaveValue('7');
  await expect(v.panel.getByLabel('Urodzenie: dzień')).toHaveValue('10');
});

test('przycisk zamknięcia zostaje widoczny przy przewijaniu edycji', async ({ page }) => {
  const v = await openView(page, KOWALSCY);
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  await v.panel.evaluate(el => (el.scrollTop = el.scrollHeight));
  await expect.poll(() => v.panel.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  const close = v.panel.getByRole('button', { name: 'Zamknij' });
  const [box, panelBox] = [(await close.boundingBox())!, (await v.panel.boundingBox())!];
  expect(box.y).toBeGreaterThanOrEqual(panelBox.y - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(panelBox.y + 80);
  await close.click();
  await expect(v.panel).toBeHidden();
});
