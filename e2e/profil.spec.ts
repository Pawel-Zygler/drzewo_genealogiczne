import { expect, test } from '@playwright/test';
import { KOWALSCY, openView } from './helpers';

test.describe('Wokół osoby: profil', () => {
  test('zapisanie wszystkich pól profilu', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('żona', 'Anna Kowalska');
    await v.openPanel();
    await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await v.panel.getByLabel('Imię i nazwisko').fill('Anna Kowalska z d. Nowak');
    await v.panel.getByLabel('Kim jest (opis)').fill('Babcia ze strony mamy');
    await v.panel.getByLabel('Urodzenie', { exact: true }).fill('1931-03-14');
    await v.panel.getByLabel('Śmierć', { exact: true }).fill('2010-11-02');
    await v.panel.getByLabel('Notatki').fill('Piekła najlepszy sernik.');
    await v.panel.getByRole('button', { name: 'Zapisz' }).click();

    await expect(v.panel.getByRole('heading', { name: 'Anna Kowalska z d. Nowak' })).toBeVisible();
    await expect(v.panel.getByText('ur. 14 marca 1931 · zm. 2 listopada 2010')).toBeVisible();
    await v.closePanel();

    // A date of death marks the person as deceased.
    await expect(v.focusName).toHaveText('Anna Kowalska z d. Nowak †');
    await expect(v.focus).toContainText('Babcia ze strony mamy');
    await expect(v.focus).toContainText('14 marca 1931 – 2 listopada 2010');
    await expect(v.focus).toContainText('Piekła najlepszy sernik.');

    await page.reload();
    await expect(v.focusName).toHaveText('Anna Kowalska z d. Nowak †');
    await v.goTo('mąż', 'Jan Kowalski (Ty)');
    await expect(v.card('żona', 'Anna Kowalska z d. Nowak')).toContainText('14 marca 1931 – 2 listopada 2010');
  });

  test('wyczyszczenie pól i zmiana płci', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    const edit = async () => v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await edit();
    await v.panel.getByLabel('Kim jest (opis)').fill('Dziadek');
    await v.panel.getByLabel('Osoba nie żyje').check();
    await v.panel.getByRole('button', { name: 'Zapisz' }).click();
    await expect(v.focusName).toHaveText('Jan Kowalski (Ty) †');

    await edit();
    await expect(v.panel.getByLabel('Kim jest (opis)')).toHaveValue('Dziadek');
    await v.panel.getByLabel('Kim jest (opis)').fill('');
    await v.panel.getByLabel('Osoba nie żyje').uncheck();
    await v.panel.getByRole('button', { name: 'Zapisz' }).click();
    await expect(v.focusName).toHaveText('Jan Kowalski (Ty)');
    const jan = (await v.saved()).nodes!.find(n => n.id === 'jan')!;
    expect(jan.role).toBeUndefined();
    expect((jan as any).deceased).toBeUndefined();

    await edit();
    await v.panel.getByLabel('Płeć').selectOption('Kobieta');
    await v.panel.getByRole('button', { name: 'Zapisz' }).click();
    await v.closePanel();
    await v.goTo('córka', 'Ola Kowalska');
    await expect(v.card('matka', 'Jan Kowalski (Ty)')).toBeVisible();
  });

  test('anulowanie edycji niczego nie zmienia', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await v.panel.getByLabel('Imię i nazwisko').fill('Ktoś Inny');
    await v.panel.getByRole('button', { name: 'Anuluj' }).click();
    await expect(v.panel.getByRole('heading', { name: 'Jan Kowalski (Ty)' })).toBeVisible();
    await expect(v.focusName).toHaveText('Jan Kowalski (Ty)');
    expect((await v.saved()).nodes!.find(n => n.id === 'jan')!.label).toBe('Jan Kowalski (Ty)');
  });

  test('bez imienia nie da się zapisać', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await v.panel.getByLabel('Imię i nazwisko').fill('   ');
    await expect(v.panel.getByRole('button', { name: 'Zapisz' })).toBeDisabled();
  });
});

test.describe('Wokół osoby: dodanie osoby', () => {
  test('nowa osoba bez powiązań', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await page.getByRole('button', { name: 'Dodaj osobę', exact: true }).click();
    await expect(v.panel.getByRole('heading', { name: 'Nowa osoba' })).toBeVisible();
    await v.panel.getByLabel('Imię i nazwisko').fill('Stefan Nowak');
    await v.panel.getByLabel('Płeć').selectOption('Mężczyzna');
    await v.panel.getByLabel('Urodzenie', { exact: true }).fill('1990-06-01');
    await v.panel.getByRole('button', { name: 'Dodaj osobę' }).click();

    // The panel switches to the new person, ready to add relatives.
    await expect(v.panel.getByRole('heading', { name: 'Stefan Nowak' })).toBeVisible();
    await expect(v.panel.getByRole('button', { name: 'Dodaj rodzica' })).toBeVisible();
    await v.panel.getByRole('button', { name: 'Pokaż drzewo tej osoby' }).click();
    await expect(v.panel).toBeHidden();
    await expect(v.focusName).toHaveText('Stefan Nowak');
    await expect(v.focus).toContainText('ur. 1 czerwca 1990');
    await expect(page.getByText('Ta osoba nie ma jeszcze w drzewie żadnych krewnych.')).toBeVisible();

    await page.reload();
    await expect(v.focusName).toHaveText('Stefan Nowak');
    expect((await v.saved()).nodes!.find(n => n.label === 'Stefan Nowak')).toMatchObject({ id: 'stefan_nowak', gender: 'male' });
  });

  test('dwie osoby o tym samym imieniu dostają różne identyfikatory', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: 'Dodaj osobę', exact: true }).click();
      await v.panel.getByLabel('Imię i nazwisko').fill('Ola Kowalska');
      await v.panel.getByRole('button', { name: 'Dodaj osobę' }).click();
      await v.closePanel();
    }
    const ids = (await v.saved()).nodes!.filter(n => n.label === 'Ola Kowalska').map(n => n.id);
    expect(ids).toEqual(['ola', 'ola_kowalska', 'ola_kowalska_2']);
  });

  test('anulowanie dodawania niczego nie zapisuje', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await page.getByRole('button', { name: 'Dodaj osobę', exact: true }).click();
    await v.panel.getByLabel('Imię i nazwisko').fill('Nikt');
    await v.panel.getByRole('button', { name: 'Anuluj' }).click();
    await expect(v.panel).toBeHidden();
    expect((await v.saved()).nodes).toHaveLength(KOWALSCY.length);
  });
});
