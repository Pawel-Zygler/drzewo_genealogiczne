import { expect, test } from '@playwright/test';
import { KOWALSCY, openView, type SeedPerson } from './helpers';

// Birth and death in the edit form are picked from a calendar (input type=date).

test('data urodzenia to pole kalendarza, zapisane i wyświetlone po polsku', async ({ page }) => {
  const v = await openView(page, KOWALSCY);
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  const born = v.panel.getByLabel('Urodzenie', { exact: true });
  await expect(born).toHaveAttribute('type', 'date');
  await expect(v.panel.getByLabel('Śmierć', { exact: true })).toHaveAttribute('type', 'date');
  await born.fill('1936-05-12');
  await v.panel.getByRole('button', { name: 'Zapisz' }).click();
  await expect(v.panel.getByText('ur. 12 maja 1936')).toBeVisible();
  expect((await v.saved()).nodes!.find(n => n.id === 'jan')).toMatchObject({ born: '1936-05-12' });

  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  await expect(v.panel.getByLabel('Urodzenie', { exact: true })).toHaveValue('1936-05-12');
  await v.panel.getByRole('button', { name: 'Wyczyść' }).click();
  await v.panel.getByRole('button', { name: 'Zapisz' }).click();
  await expect(v.panel.getByText(/ur\./)).toHaveCount(0);
});

test('data z przyszłości nie przechodzi', async ({ page }) => {
  const v = await openView(page, KOWALSCY);
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  await v.panel.getByLabel('Śmierć', { exact: true }).fill('2999-01-01');
  await v.panel.getByRole('button', { name: 'Zapisz' }).click();
  // The browser refuses a date after today, so the form stays open and nothing is saved.
  await expect(v.panel.getByRole('button', { name: 'Zapisz' })).toBeVisible();
  expect((await v.saved()).nodes!.find(n => n.id === 'jan')!).not.toHaveProperty('died', '2999-01-01');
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
  await expect(v.panel.getByLabel('Urodzenie', { exact: true })).toHaveValue('2024-07-10');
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
