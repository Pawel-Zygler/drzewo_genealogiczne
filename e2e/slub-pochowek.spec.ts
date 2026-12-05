import { expect, test } from '@playwright/test';
import { KOWALSCY, openView, setDate } from './helpers';

// Wedding date and place (kept on both spouses), death place and burial in the edit form and the panel.

test('ślub, miejsce śmierci i pochówek: zapis, widok w panelu i u małżonka', async ({ page }) => {
  await page.route('**/nominatim.openstreetmap.org/**', route => route.fulfill({ json: [] }));
  const v = await openView(page, KOWALSCY);
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();

  // Death place and burial appear once the person is marked as deceased.
  await expect(v.panel.getByLabel('Miejsce pochówku (cmentarz)')).toBeVisible();
  await setDate(v.panel, 'Śmierć', '1971-01-20');
  await v.panel.getByRole('textbox', { name: 'Miejsce śmierci', exact: true }).fill('Opacz');
  await v.panel.getByLabel('Miejsce pochówku (cmentarz)').fill('Cmentarz w Skolimowie');
  await setDate(v.panel, 'Ślub z: Anna Kowalska', '1832-07-21');
  await v.panel.getByLabel('Miejsce ślubu z: Anna Kowalska').fill('Czernidła');
  await v.panel.getByRole('button', { name: 'Zapisz' }).click();

  await expect(v.panel.getByText('zm. 20 stycznia 1971, Opacz')).toBeVisible();
  await expect(v.panel.getByText('Pochowany: Cmentarz w Skolimowie')).toBeVisible();
  await expect(v.panel.getByText('ślub 21 lipca 1832, Czernidła')).toBeVisible();

  const nodes = (await v.saved()).nodes as any[];
  expect(nodes.find(n => n.id === 'jan')).toMatchObject({
    deathPlace: { name: 'Opacz' },
    burial: 'Cmentarz w Skolimowie',
    marriages: [{ spouseId: 'anna', date: '1832-07-21', place: 'Czernidła' }],
  });
  // The wife sees the same wedding.
  expect(nodes.find(n => n.id === 'anna').marriages).toEqual([{ spouseId: 'jan', date: '1832-07-21', place: 'Czernidła' }]);
  await v.panel.getByRole('button', { name: /Anna Kowalska/ }).click();
  await expect(v.panel.getByText('ślub 21 lipca 1832, Czernidła')).toBeVisible();

  // Clearing the wedding removes it from both spouses.
  await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
  await expect(v.panel.getByLabel('Miejsce ślubu z: Jan Kowalski (Ty)')).toHaveValue('Czernidła');
  await v.panel.getByLabel('Miejsce ślubu z: Jan Kowalski (Ty)').fill('');
  await v.panel.getByRole('group', { name: 'Ślub z: Jan Kowalski (Ty)' }).getByRole('button', { name: 'Wyczyść' }).click();
  await v.panel.getByRole('button', { name: 'Zapisz' }).click();
  await expect(v.panel.getByText(/ślub /)).toHaveCount(0);
  const after = (await v.saved()).nodes as any[];
  expect(after.find(n => n.id === 'jan').marriages).toBeUndefined();
  expect(after.find(n => n.id === 'anna').marriages).toBeUndefined();
});
