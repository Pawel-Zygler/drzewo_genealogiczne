import { expect, test } from '@playwright/test';
import { KOWALSCY, seed } from './helpers';

// The maiden name shows under the main name on the cards of every view.
const FAMILY = KOWALSCY.map(p =>
  p.id === 'anna' ? ({ ...p, maidenName: 'Nowak' } as typeof p)
  : p.id === 'ola' ? { ...p, label: 'Ola Kowalska (Ty)' }
  : p.id === 'jan' ? ({ ...p, label: 'Jan Kowalski', maidenName: 'Zapomniane' } as typeof p)
  : p,
);

const VIEWS = [
  { id: 2, name: 'Tablica' },
  { id: 4, name: 'Wokół osoby' },
  { id: 3, name: 'Rodowód' },
  { id: 1, name: 'Klasyczny' },
];

for (const v of VIEWS) {
  test(`${v.name}: pod nazwiskiem kobiety widać nazwisko panieńskie`, async ({ page }) => {
    await seed(page, FAMILY);
    await page.goto(`?widok=${v.id}`);
    await expect(page.locator('main, .app-container').getByText('Anna Kowalska', { exact: true }).locator('visible=true').first()).toBeVisible();
    await expect(page.getByText('z d. Nowak', { exact: true }).first()).toBeVisible();
    // Only women: a stray maiden name on a man is not shown.
    await expect(page.getByText('z d. Zapomniane')).toHaveCount(0);
  });
}
