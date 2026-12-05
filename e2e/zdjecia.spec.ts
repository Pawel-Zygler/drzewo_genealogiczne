import { expect, test } from '@playwright/test';
import { KOWALSCY, openView, png } from './helpers';

const RED = { name: 'czerwone.png', mimeType: 'image/png', buffer: png([200, 30, 40]) };
const BLUE = { name: 'niebieskie.png', mimeType: 'image/png', buffer: png([30, 60, 200]) };

test.describe('Wokół osoby: zdjęcia', () => {
  test('dodanie, zmiana i usunięcie zdjęcia', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    const initials = await v.focusPhoto();
    expect(initials).toMatch(/^data:image\/svg\+xml/);

    await v.openPanel();
    await expect(v.panel.getByRole('button', { name: 'Usuń zdjęcie' })).toHaveCount(0);
    await v.uploadPhoto(RED);
    // Removing a photo sits in the edit form now, not right under the name.
    await expect(v.panel.getByRole('button', { name: 'Usuń zdjęcie' })).toHaveCount(0);
    await expect.poll(() => v.focusPhoto()).toMatch(/^data:image\/jpeg/);
    const red = await v.focusPhoto();
    await expect(v.panel.getByRole('img', { name: 'Jan Kowalski (Ty)' })).toHaveAttribute('src', red!);

    await v.uploadPhoto(BLUE);
    await expect.poll(() => v.focusPhoto()).not.toBe(red);
    const blue = await v.focusPhoto();
    expect(blue).toMatch(/^data:image\/jpeg/);
    expect((await v.saved()).photos).toEqual({ jan: blue });

    await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await v.panel.getByRole('button', { name: 'Usuń zdjęcie' }).click();
    await expect.poll(() => v.focusPhoto()).toBe(initials);
    expect((await v.saved()).photos).toEqual({});
    // ...and can be put back for a few seconds.
    await v.panel.getByRole('button', { name: 'Cofnij' }).click();
    await expect.poll(() => v.focusPhoto()).toBe(blue);
  });

  test('zdjęcie zostaje po odświeżeniu i widać je na karcie krewnego', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('córka', 'Ola Kowalska');
    await v.openPanel();
    await v.uploadPhoto(RED);
    await expect.poll(() => v.focusPhoto()).toMatch(/^data:image\/jpeg/);
    const photo = await v.focusPhoto();

    await page.reload();
    await expect(v.focusName).toHaveText('Ola Kowalska');
    expect(await v.focusPhoto()).toBe(photo);
    await v.goTo('ojciec', 'Jan Kowalski (Ty)');
    await expect(v.card('córka', 'Ola Kowalska').locator('img')).toHaveAttribute('src', photo!);
  });

  test('zdjęcie jest przycinane do kwadratu i zmniejszane', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.uploadPhoto({ name: 'duze.png', mimeType: 'image/png', buffer: png([10, 150, 60], 900) });
    await expect.poll(() => v.focusPhoto()).toMatch(/^data:image\/jpeg/);
    const size = await page.evaluate(async src => {
      const img = new Image();
      img.src = src!;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, await v.focusPhoto());
    expect(size).toEqual([240, 240]);
  });

  test('plik, który nie jest obrazem, pokazuje błąd i niczego nie zapisuje', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.uploadPhoto({ name: 'notatka.png', mimeType: 'image/png', buffer: Buffer.from('to nie jest obraz') });
    await expect(v.toast).toHaveText('Nie udało się wczytać zdjęcia.');
    expect((await v.saved()).photos).toEqual({});
  });
});
