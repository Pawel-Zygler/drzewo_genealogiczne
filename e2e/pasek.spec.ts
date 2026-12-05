import { expect, test } from '@playwright/test';

// The toolbar above each view: "Dodaj osobę" must never cover the filters next to it,
// and no filter may be cut off (on a phone the classic view's family buttons used to be).

const VIEWS = [
  { id: '2', name: 'Drzewo: rodami' },
  { id: '4', name: 'Wokół osoby' },
  { id: '3', name: 'Rodowód' },
  { id: '1', name: 'Drzewo: całość' },
];

for (const v of VIEWS) {
  test(`pasek narzędzi: „Dodaj osobę” nie nachodzi na filtry (${v.name})`, async ({ page }) => {
    await page.goto(`?widok=${v.id}`);
    const toolbar = page.locator('.alt-toolbar');
    const add = toolbar.getByRole('button', { name: 'Dodaj osobę' });
    await expect(add).toBeVisible();

    const problems = await toolbar.evaluate(bar => {
      type R = { left: number; right: number; top: number; bottom: number };
      const overlap = (a: R, b: R) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const inside = (a: R, b: R) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
      const name = (el: Element) =>
        el instanceof HTMLSelectElement ? `lista „${el.selectedOptions[0]?.text}”` : (el.textContent || (el as HTMLInputElement).placeholder || el.tagName).trim();
      const controls = [...bar.querySelectorAll('button, select, input')].filter(el => {
        const r = el.getBoundingClientRect();
        // Zoom buttons float over the tree on phones; they are not part of the row.
        return r.width > 0 && r.height > 0 && !el.closest('.alt-zoom');
      });
      const add = controls.find(el => el.textContent?.trim() === 'Dodaj osobę')!;
      if (!add) return ['brak przycisku Dodaj osobę'];
      const out: string[] = [];
      const addR = add.getBoundingClientRect();
      for (const el of controls) {
        const r = el.getBoundingClientRect();
        if (el !== add && overlap(r, addR)) out.push(`nachodzi: ${name(el)}`);
        // Nor may any two other controls cover each other.
        for (const other of controls) {
          if (other === el || other === add || el === add || !(el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
          if (el.contains(other) || other.contains(el)) continue;
          if (overlap(r, other.getBoundingClientRect())) out.push(`${name(el)} nachodzi na ${name(other)}`);
        }
        if (r.right > window.innerWidth + 1 || r.left < -1) out.push(`poza ekranem: ${name(el)}`);
        // Cut off by a scrolling or clipping box between it and the toolbar.
        for (let p = el.parentElement; p && p !== bar.parentElement; p = p.parentElement) {
          const o = getComputedStyle(p);
          if (/(auto|scroll|hidden|clip)/.test(o.overflowX + o.overflowY) && !inside(r, p.getBoundingClientRect())) {
            out.push(`ucięty: ${name(el)}`);
            break;
          }
        }
      }
      return out;
    });
    expect(problems).toEqual([]);
  });
}

test('nagłówek jest niski: bez kafli z liczbami i podpisów nad rzędami, „Dodaj osobę” ma plus', async ({ page, isMobile }) => {
  await page.goto('?widok=2');
  for (const h of ['Drzewo w liczbach', 'Widok drzewa', 'Wybierz ród albo dodaj osobę']) {
    await expect(page.getByText(h, { exact: true })).toHaveCount(0);
  }
  const header = (await page.locator('header.header').boundingBox())!;
  expect(header.height).toBeLessThan(isMobile ? 120 : 90);
  const add = page.getByRole('button', { name: 'Dodaj osobę', exact: true });
  await expect(add.locator('svg.icon')).toHaveCount(1);
});
