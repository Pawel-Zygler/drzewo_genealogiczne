import { expect, type Locator, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';

// Helpers for the "Wokół osoby" view (?widok=4). Each test gets its own
// browser context, so its own localStorage: tests never see each other's edits.

type Gender = 'male' | 'female';
type Rel = { id: string; type: 'blood' | 'married' };
export type SeedPerson = {
  id: string;
  label: string;
  gender: Gender;
  role?: string;
  branch?: string;
  parents?: Rel[];
  children?: Rel[];
  spouses?: Rel[];
  siblings?: Rel[];
};

const blood = (...ids: string[]) => ids.map(id => ({ id, type: 'blood' as const }));
const married = (...ids: string[]) => ids.map(id => ({ id, type: 'married' as const }));

/**
 * A small family that is easy to check by hand:
 * Jan (Ty) married to Anna, daughter Ola; Zenon is in the tree but related to nobody.
 */
export const KOWALSCY: SeedPerson[] = [
  { id: 'jan', label: 'Jan Kowalski (Ty)', gender: 'male', spouses: married('anna'), children: blood('ola') },
  { id: 'anna', label: 'Anna Kowalska', gender: 'female', spouses: married('jan'), children: blood('ola') },
  { id: 'ola', label: 'Ola Kowalska', gender: 'female', parents: blood('jan', 'anna') },
  { id: 'zenon', label: 'Zenon Obcy', gender: 'male' },
];

/** Open version 4. With `family`, the browser starts from that tree instead of the real one (only on the first load, so reloads keep edits). */
export async function openView(page: Page, family?: SeedPerson[]) {
  if (family) await seed(page, family);
  await page.goto('?widok=4');
  await expect(focusCard(page)).toBeVisible();
  return new View(page);
}

/** Start the browser from `family` instead of the real tree (first load only, so reloads keep edits). */
export async function seed(page: Page, family: SeedPerson[]) {
  {
    const nodes = family.map(p => ({ branch: 'other', parents: [], children: [], spouses: [], siblings: [], ...p }));
    await page.addInitScript(json => {
      if (sessionStorage.getItem('e2e.seeded')) return;
      sessionStorage.setItem('e2e.seeded', '1');
      localStorage.setItem('drzewo.nodes.v1', json);
    }, JSON.stringify(nodes));
  }
}

export const focusCard = (page: Page) => page.locator('article.ff-focus');

export const KIND_BUTTON = { parent: 'Dodaj rodzica', spouse: 'Dodaj małżonka', child: 'Dodaj dziecko', sibling: 'Dodaj rodzeństwo' } as const;
export const BAND = { parent: 'Rodzice', spouse: 'Małżonkowie', child: 'Dzieci', sibling: 'Rodzeństwo' } as const;
export const PANEL_GROUP = { parent: 'Rodzice', spouse: 'Małżonkowie', child: 'Dzieci', sibling: 'Rodzeństwo' } as const;
export type Kind = keyof typeof KIND_BUTTON;

export class View {
  constructor(readonly page: Page) {}

  get focus() {
    return focusCard(this.page);
  }
  get focusName() {
    return this.focus.locator('h2');
  }
  get panel() {
    return this.page.getByRole('complementary', { name: 'Szczegóły osoby' });
  }
  get toast() {
    return this.page.getByRole('alert');
  }
  get kinship() {
    return this.page.locator('.ff-aside');
  }

  /** A section around the person: Rodzice, Rodzeństwo, Małżonkowie or Dzieci. */
  band(kind: Kind) {
    return this.page.getByRole('region', { name: BAND[kind] });
  }

  /** The card of a relative around the person, e.g. card('matka', 'Anna Kowalska'). */
  card(word: string, label: string) {
    return this.page.getByRole('button', { name: `${word}: ${label}. Przejdź do tej osoby`, exact: true });
  }

  async goTo(word: string, label: string) {
    await this.card(word, label).click();
    await expect(this.focusName).toHaveText(new RegExp(`^${escape(label)}`));
  }

  async search(text: string, pick?: string) {
    const box = this.page.getByRole('searchbox', { name: 'Znajdź osobę w drzewie' });
    await box.fill(text);
    if (pick) await this.page.getByRole('listbox').getByRole('button', { name: pick }).click();
    else await box.press('Enter');
  }

  async openPanel() {
    await this.focus.getByRole('button', { name: /Edytuj lub dodaj krewnych|Pokaż szczegóły/ }).click();
    await expect(this.panel).toBeVisible();
    return this.panel;
  }

  async closePanel() {
    await this.panel.getByRole('button', { name: 'Zamknij' }).click();
    await expect(this.panel).toBeHidden();
  }

  /** The people listed in the panel under one heading. */
  panelList(kind: Kind) {
    return this.panel.locator('div', { has: this.page.getByRole('heading', { name: PANEL_GROUP[kind], exact: true }) }).locator('.rel-list > li');
  }

  /** Just the names in a panel group (without "+ data ślubu" and the wedding line). */
  panelNames(kind: Kind) {
    return this.panelList(kind).locator('.rel-name');
  }

  /** Add a brand new relative from the panel (which must be open). */
  async addNewRelative(kind: Kind, label: string, opts: { gender?: Gender; coParent?: string; role?: string } = {}) {
    await this.panel.getByRole('button', { name: KIND_BUTTON[kind], exact: true }).click();
    if (opts.coParent !== undefined) await this.panel.getByLabel('Drugi rodzic').selectOption({ label: opts.coParent });
    await fillName(this.panel, label);
    if (opts.gender) await this.panel.getByLabel('Płeć').selectOption(opts.gender === 'male' ? 'Mężczyzna' : 'Kobieta');
    if (opts.role) await this.panel.getByLabel('Kim jest (opis)').fill(opts.role);
    await this.panel.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(this.panel.getByRole('button', { name: KIND_BUTTON[kind], exact: true })).toBeVisible();
  }

  /** Connect someone who is already in the tree. */
  async linkExisting(kind: Kind, option: string, coParent?: string) {
    await this.panel.getByRole('button', { name: KIND_BUTTON[kind], exact: true }).click();
    const box = this.panel.getByRole('combobox', { name: 'Imię' });
    await box.fill(option.replace(/ \(.*$/, ''));
    await this.panel.getByRole('option', { name: option, exact: true }).click();
    await expect(this.panel.getByRole('button', { name: 'Połącz' })).toBeVisible();
    if (coParent !== undefined) await this.panel.getByLabel('Drugi rodzic').selectOption({ label: coParent });
    await this.panel.getByRole('button', { name: 'Połącz' }).click();
    await expect(this.panel.getByRole('button', { name: KIND_BUTTON[kind], exact: true })).toBeVisible();
  }

  /** Options offered when connecting someone already in the tree. */
  async existingCandidates(kind: Kind) {
    await this.panel.getByRole('button', { name: KIND_BUTTON[kind], exact: true }).click();
    await this.panel.getByRole('combobox', { name: 'Imię' }).focus();
    const list = this.panel.getByRole('listbox', { name: 'Osoby już w drzewie' });
    const opts = (await list.count()) ? await list.getByRole('option').allTextContents() : [];
    await this.panel.getByRole('button', { name: 'Anuluj' }).click();
    return opts;
  }

  async unlink(kind: Kind, label: string) {
    // "Odłącz" is tucked behind a toggle so it cannot be pressed by accident.
    const toggle = this.panel.getByRole('button', { name: 'Odłącz kogoś z krewnych…' });
    if (await toggle.isVisible()) await toggle.click();
    await this.panelList(kind).filter({ hasText: label }).getByRole('button', { name: 'Odłącz' }).click();
    await expect(this.panelList(kind).filter({ hasText: label })).toHaveCount(0);
  }

  async deleteFromPanel() {
    await this.panel.getByRole('button', { name: 'Usuń osobę z drzewa' }).click();
    await this.panel.getByRole('button', { name: 'Tak, usuń' }).click();
    await expect(this.panel).toBeHidden();
  }

  /** Upload a picture through the hidden file input behind "Zmień zdjęcie". */
  async uploadPhoto(file: { name: string; mimeType: string; buffer: Buffer }) {
    await this.panel.locator('input[type="file"]').setInputFiles(file);
  }

  async focusPhoto() {
    return this.focus.locator('img').getAttribute('src');
  }

  /** What is saved in this browser right now. */
  async saved() {
    return this.page.evaluate(() => ({
      nodes: JSON.parse(localStorage.getItem('drzewo.nodes.v1') || 'null') as SeedPerson[] | null,
      photos: JSON.parse(localStorage.getItem('drzewo.photos.v1') || '{}') as Record<string, string>,
    }));
  }
}

export function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A solid-colour PNG, built by hand so the tests need no image files. */
export function png(rgb: [number, number, number], size = 64) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => rgb).flat())]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Fill the separate "Imię" and "Nazwisko" fields from a full name (surname = last word). */
export async function fillName(panel: Locator, full: string) {
  const words = full.trim().split(/\s+/);
  const [first, last] = words.length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [full, ''];
  await panel.getByLabel('Imię', { exact: true }).fill(first);
  await panel.getByLabel('Nazwisko', { exact: true }).fill(last);
}

/** Pick a birth or death date ("1936", "1936-05" or "1936-05-12") from the day, month and year lists. */
export async function setDate(panel: Locator, label: string, value: string) {
  const [y, m, d] = value.split('-');
  await panel.getByLabel(`${label}: rok`).selectOption(y);
  if (m) await panel.getByLabel(`${label}: miesiąc`).selectOption(String(+m));
  if (d) await panel.getByLabel(`${label}: dzień`).selectOption(String(+d));
}
