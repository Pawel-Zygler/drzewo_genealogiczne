import { expect, test } from '@playwright/test';
import { KOWALSCY, openView, png } from './helpers';

test.describe('Wokół osoby: usunięcie profilu', () => {
  test('usunięcie krewnego razem ze zdjęciem', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('córka', 'Ola Kowalska');
    await v.openPanel();
    await v.uploadPhoto({ name: 'ola.png', mimeType: 'image/png', buffer: png([0, 120, 0]) });
    await expect.poll(async () => Object.keys((await v.saved()).photos)).toEqual(['ola']);

    // First a change of mind, then for real.
    await v.panel.getByRole('button', { name: 'Usuń osobę z drzewa' }).click();
    await expect(v.panel.getByText('Usunąć Ola Kowalska z drzewa?')).toBeVisible();
    await v.panel.getByRole('button', { name: 'Anuluj' }).click();
    await expect(v.panel.getByRole('button', { name: 'Usuń osobę z drzewa' })).toBeVisible();
    await v.deleteFromPanel();

    // The view goes back to "Ty", and Ola is gone everywhere.
    await expect(v.focusName).toHaveText('Jan Kowalski (Ty)');
    await expect(v.band('child')).toHaveCount(0);
    await v.goTo('żona', 'Anna Kowalska');
    await expect(v.band('child')).toHaveCount(0);
    const saved = await v.saved();
    expect(saved.nodes!.map(n => n.id)).toEqual(['jan', 'anna', 'zenon']);
    expect(saved.photos).toEqual({});
    await page.getByRole('searchbox').fill('Ola');
    await expect(page.getByText('Nikt w drzewie nie pasuje do „Ola”.')).toBeVisible();

    await page.reload();
    await expect(v.focusName).toHaveText('Anna Kowalska');
    await expect(v.band('child')).toHaveCount(0);
  });

  test('usunięcie osoby z listy „Ostatnio oglądani” znika z tej listy', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('żona', 'Anna Kowalska');
    await v.goTo('córka', 'Ola Kowalska');
    await expect(v.kinship.locator('.ff-trail')).toContainText('Anna Kowalska');
    await v.goTo('matka', 'Anna Kowalska');
    await v.openPanel();
    await v.deleteFromPanel();
    await expect(v.kinship.locator('.ff-trail')).not.toContainText('Anna Kowalska');
  });

  test('usunięcie samego siebie („Ty”) przenosi do innej osoby', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.deleteFromPanel();
    await expect(v.focusName).toHaveText('Anna Kowalska');
    await expect(v.card('córka', 'Ola Kowalska')).toBeVisible();
  });

  test('usunięcie ostatniej osoby zostawia pusty widok z możliwością dodania kogoś', async ({ page }) => {
    const v = await openView(page, [KOWALSCY[3]]);
    await v.openPanel();
    await v.deleteFromPanel();
    await expect(page.getByText('Drzewo jest puste.')).toBeVisible();
    await page.getByRole('button', { name: 'Dodaj osobę', exact: true }).click();
    await v.panel.getByLabel('Imię i nazwisko').fill('Pierwsza Osoba');
    await v.panel.getByRole('button', { name: 'Dodaj osobę' }).click();
    await v.closePanel();
    await expect(v.focusName).toHaveText('Pierwsza Osoba');
  });
});
