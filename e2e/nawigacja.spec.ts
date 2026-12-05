import { expect, test } from '@playwright/test';
import { KOWALSCY, openView } from './helpers';

test.describe('Wokół osoby: poruszanie się po rodzinie', () => {
  test('otwiera się na osobie oznaczonej „(Ty)” z jej najbliższymi', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await expect(v.focusName).toHaveText('Jan Kowalski (Ty)');
    await expect(v.card('żona', 'Anna Kowalska')).toBeVisible();
    await expect(v.card('córka', 'Ola Kowalska')).toBeVisible();
    await expect(v.band('parent')).toHaveCount(0);
    await expect(page.getByText('● Tryb lokalny')).toBeVisible();
    // Nothing to explain about yourself: the kinship column appears once someone else is picked.
    await expect(page.locator('.ff-aside')).toHaveCount(0);
  });

  test('klik w krewnego przenosi do niego i pokazuje, jak jesteście spokrewnieni', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('córka', 'Ola Kowalska');
    await expect(v.card('ojciec', 'Jan Kowalski (Ty)')).toBeVisible();
    await expect(v.card('matka', 'Anna Kowalska')).toBeVisible();
    await expect(v.kinship.locator('.ff-path')).toContainText('córka');
    await expect(v.kinship).toContainText('Ostatnio oglądani');

    await v.goTo('matka', 'Anna Kowalska');
    await expect(v.kinship.locator('.ff-path')).toContainText('żona');
    // Back to "Ty" from the chain of relations.
    await v.kinship.getByRole('button', { name: 'Jan Kowalski (Ty)' }).first().click();
    await expect(v.focusName).toHaveText('Jan Kowalski (Ty)');
  });

  test('„Ostatnio oglądani” wraca do poprzedniej osoby', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('córka', 'Ola Kowalska');
    await v.goTo('matka', 'Anna Kowalska');
    await v.kinship.locator('.ff-trail').getByRole('button', { name: 'Ola Kowalska' }).click();
    await expect(v.focusName).toHaveText('Ola Kowalska');
  });

  test('wyszukiwarka znajduje osobę bez polskich znaków i po Enterze', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.search('zenon');
    await expect(v.focusName).toHaveText('Zenon Obcy');
    await expect(v.kinship).toContainText('Tej osoby nie łączy z Tobą żadna zapisana relacja.');
    await expect(page.getByText('Ta osoba nie ma jeszcze w drzewie żadnych krewnych.')).toBeVisible();

    await v.search('kowalska', 'Anna Kowalska');
    await expect(v.focusName).toHaveText('Anna Kowalska');

    await page.getByRole('searchbox').fill('xyz');
    await expect(page.getByText('Nikt w drzewie nie pasuje do „xyz”.')).toBeVisible();
  });

  test('pamięta oglądaną osobę po odświeżeniu', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('żona', 'Anna Kowalska');
    await page.reload();
    await expect(v.focusName).toHaveText('Anna Kowalska');
  });

  test('panel zamyka się krzyżykiem i klawiszem Escape', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.closePanel();
    await v.openPanel();
    await page.keyboard.press('Escape');
    await expect(v.panel).toBeHidden();
  });

  test('„Pokaż drzewo tej osoby” w panelu krewnego przenosi do niego', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.panelList('child').getByRole('button', { name: 'Ola Kowalska' }).click();
    await expect(v.panel.getByRole('heading', { name: 'Ola Kowalska' })).toBeVisible();
    await v.panel.getByRole('button', { name: 'Pokaż drzewo tej osoby' }).click();
    await expect(v.panel).toBeHidden();
    await expect(v.focusName).toHaveText('Ola Kowalska');
  });

  test('prawdziwe drzewo: od Pawła do dziadków przez żonę', async ({ page }) => {
    const v = await openView(page);
    await expect(v.focusName).toHaveText('Paweł (Ty)');
    await v.goTo('żona', 'Małgorzata (Gosia)');
    await expect(v.band('parent').getByRole('button')).toHaveCount(2);
    await expect(v.band('sibling')).toContainText('Marcin');
  });
});
