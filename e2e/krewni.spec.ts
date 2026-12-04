import { expect, test } from '@playwright/test';
import { KOWALSCY, openView, type Kind, type SeedPerson, fillName } from './helpers';

// Each kind of relative, added as a new person or as someone already in the
// tree, then unlinked again. Zenon (no relatives) is the person being edited,
// so every kind is allowed.

const WORD: Record<Kind, { male: string; female: string }> = {
  parent: { male: 'ojciec', female: 'matka' },
  spouse: { male: 'mąż', female: 'żona' },
  child: { male: 'syn', female: 'córka' },
  sibling: { male: 'brat', female: 'siostra' },
};
const KINDS: Kind[] = ['parent', 'spouse', 'child', 'sibling'];
const INVERSE: Record<Kind, Kind> = { parent: 'child', child: 'parent', spouse: 'spouse', sibling: 'sibling' };

async function openZenon(page: import('@playwright/test').Page, family: SeedPerson[] = KOWALSCY) {
  const v = await openView(page, family);
  await v.search('Zenon');
  await expect(v.focusName).toHaveText('Zenon Obcy');
  await v.openPanel();
  return v;
}

for (const kind of KINDS) {
  test.describe(`krewny: ${kind}`, () => {
    test(`dodanie nowej osoby jako ${kind}`, async ({ page }) => {
      const v = await openZenon(page);
      await v.addNewRelative(kind, 'Ewa Nowa', { gender: 'female', role: 'Dopisana w teście' });
      await expect(v.panelList(kind)).toHaveText(['Ewa NowaOdłącz']);
      await v.closePanel();

      await expect(v.band(kind)).toBeVisible();
      const card = v.card(WORD[kind].female, 'Ewa Nowa');
      await expect(card).toBeVisible();
      await expect(card).toContainText('Dopisana w teście');
      await expect(page.getByText('Ta osoba nie ma jeszcze w drzewie żadnych krewnych.')).toHaveCount(0);

      // From the new person the relation reads the other way round.
      await v.goTo(WORD[kind].female, 'Ewa Nowa');
      await expect(v.card(WORD[INVERSE[kind]].male, 'Zenon Obcy')).toBeVisible();

      await page.reload();
      await expect(v.focusName).toHaveText('Ewa Nowa');
      await expect(v.card(WORD[INVERSE[kind]].male, 'Zenon Obcy')).toBeVisible();
    });

    test(`połączenie z kimś, kto już jest w drzewie, jako ${kind}`, async ({ page }) => {
      const family = [...KOWALSCY, { id: 'marta', label: 'Marta Sama', gender: 'female' as const, role: 'Sąsiadka' }];
      const v = await openZenon(page, family);
      await v.linkExisting(kind, 'Marta Sama (Sąsiadka)');
      await expect(v.panelList(kind)).toHaveText(['Marta SamaOdłącz']);
      await v.closePanel();
      await expect(v.card(WORD[kind].female, 'Marta Sama')).toBeVisible();
      const saved = (await v.saved()).nodes!;
      expect(saved).toHaveLength(family.length);
    });

    test(`odłączenie: ${kind} znika z widoku, ale zostaje w drzewie`, async ({ page }) => {
      const v = await openZenon(page);
      await v.addNewRelative(kind, 'Ewa Nowa', { gender: 'female' });
      await v.unlink(kind, 'Ewa Nowa');
      await v.closePanel();
      await expect(v.card(WORD[kind].female, 'Ewa Nowa')).toHaveCount(0);
      await expect(page.getByText('Ta osoba nie ma jeszcze w drzewie żadnych krewnych.')).toBeVisible();
      await v.search('Ewa Nowa');
      await expect(v.focusName).toHaveText('Ewa Nowa');
      await expect(page.getByText('Ta osoba nie ma jeszcze w drzewie żadnych krewnych.')).toBeVisible();
    });

    test(`anulowanie dodawania: ${kind}`, async ({ page }) => {
      const v = await openZenon(page);
      await v.panel.getByRole('button', { name: { parent: 'Dodaj rodzica', spouse: 'Dodaj małżonka', child: 'Dodaj dziecko', sibling: 'Dodaj rodzeństwo' }[kind], exact: true }).click();
      await fillName(v.panel, 'Nikt');
      await v.panel.getByRole('button', { name: 'Anuluj' }).click();
      await expect(v.panel.getByRole('button', { name: 'Dodaj rodzica' })).toBeVisible();
      expect((await v.saved()).nodes).toHaveLength(KOWALSCY.length);
    });
  });
}

test('małżonek domyślnie dostaje przeciwną płeć', async ({ page }) => {
  const v = await openZenon(page);
  await v.panel.getByRole('button', { name: 'Dodaj małżonka' }).click();
  await expect(v.panel.getByLabel('Płeć')).toHaveValue('female');
  await v.panel.getByRole('button', { name: 'Anuluj' }).click();
  await v.closePanel();
  await v.search('Ola');
  await v.openPanel();
  await v.panel.getByRole('button', { name: 'Dodaj małżonka' }).click();
  await expect(v.panel.getByLabel('Płeć')).toHaveValue('male');
});

test.describe('jedno pole do dodawania krewnego', () => {
  const family = [...KOWALSCY, { id: 'marta', label: 'Marta Sama', gender: 'female' as const, role: 'Sąsiadka' }];

  test('wpisanie imienia podpowiada osoby z drzewa, także bez polskich znaków', async ({ page }) => {
    const v = await openZenon(page, family);
    await v.panel.getByRole('button', { name: 'Dodaj rodzeństwo', exact: true }).click();
    await v.panel.getByRole('combobox', { name: 'Imię' }).fill('sasiad');
    await expect(v.panel.getByRole('listbox', { name: 'Osoby już w drzewie' }).getByRole('option')).toHaveText(['Marta Sama (Sąsiadka)']);
    await expect(v.panel.getByRole('button', { name: 'Dodaj', exact: true })).toBeVisible();
  });

  test('wybór z listy klawiaturą łączy z istniejącą osobą, bez dodawania nowej', async ({ page }) => {
    const v = await openZenon(page, family);
    await v.panel.getByRole('button', { name: 'Dodaj rodzeństwo', exact: true }).click();
    const box = v.panel.getByRole('combobox', { name: 'Imię' });
    await box.fill('Marta');
    await box.press('Enter');
    await expect(v.panel.getByText('Połączysz z osobą, która już jest w drzewie')).toBeVisible();
    await expect(v.panel.getByLabel('Płeć')).toHaveCount(0);
    await v.panel.getByRole('button', { name: 'Połącz' }).click();
    await expect(v.panelList('sibling')).toHaveText(['Marta SamaOdłącz']);
    expect((await v.saved()).nodes!).toHaveLength(family.length);
  });

  test('gdy nikt nie pasuje, wpisane imię dodaje nową osobę', async ({ page }) => {
    const v = await openZenon(page, family);
    await v.panel.getByRole('button', { name: 'Dodaj rodzeństwo', exact: true }).click();
    await v.panel.getByRole('combobox', { name: 'Imię' }).fill('Ktoś');
    await expect(v.panel.getByText('Nikt w drzewie nie pasuje. Zostanie dodana nowa osoba.')).toBeVisible();
    await v.panel.getByLabel('Nazwisko', { exact: true }).fill('Zupełnie Nowy');
    await v.panel.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(v.panelList('sibling')).toHaveText(['Ktoś Zupełnie NowyOdłącz']);
    expect((await v.saved()).nodes!).toHaveLength(family.length + 1);
  });

  test('„Wybierz kogoś innego” cofa wybór i pozwala wpisać kogoś innego', async ({ page }) => {
    const v = await openZenon(page, family);
    await v.panel.getByRole('button', { name: 'Dodaj rodzeństwo', exact: true }).click();
    const box = v.panel.getByRole('combobox', { name: 'Imię' });
    await box.fill('Marta');
    await v.panel.getByRole('option', { name: 'Marta Sama (Sąsiadka)' }).click();
    await v.panel.getByRole('button', { name: 'Wybierz kogoś innego' }).click();
    await expect(box).toHaveValue('');
    await expect(v.panel.getByRole('button', { name: 'Dodaj', exact: true })).toBeDisabled();
  });
});

test.describe('osobne imię i nazwisko', () => {
  test('nazwisko nowego krewnego jest podpowiadane z rodziny i można je zmienić', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    // Jan Kowalski (Ty): his child gets "Kowalski" filled in.
    await v.openPanel();
    await v.panel.getByRole('button', { name: 'Dodaj dziecko', exact: true }).click();
    const last = v.panel.getByLabel('Nazwisko', { exact: true });
    await expect(last).toHaveValue('Kowalski');
    await expect(v.panel.getByText('Nazwisko podpowiedziane z rodziny')).toBeVisible();
    await v.panel.getByRole('combobox', { name: 'Imię' }).fill('Piotr');
    await v.panel.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(v.panelList('child')).toContainText(['Piotr KowalskiOdłącz']);
    const piotr = (await v.saved()).nodes!.find(n => n.label === 'Piotr Kowalski') as SeedPerson & { firstName?: string; lastName?: string };
    expect(piotr).toMatchObject({ firstName: 'Piotr', lastName: 'Kowalski' });

    // A changed surname is kept.
    await v.panel.getByRole('button', { name: 'Dodaj rodzeństwo', exact: true }).click();
    await v.panel.getByRole('combobox', { name: 'Imię' }).fill('Ewa');
    await v.panel.getByLabel('Nazwisko', { exact: true }).fill('Nowak');
    await v.panel.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(v.panelList('sibling')).toHaveText(['Ewa NowakOdłącz']);
  });

  test('edycja ma osobne pola, a prosta nazwa dzieli się sama', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('żona', 'Anna Kowalska');
    await v.openPanel();
    await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await expect(v.panel.getByLabel('Imię', { exact: true })).toHaveValue('Anna');
    await expect(v.panel.getByLabel('Nazwisko', { exact: true })).toHaveValue('Kowalska');
    await v.panel.getByLabel('Nazwisko', { exact: true }).fill('Kowalska-Nowak');
    await v.panel.getByRole('button', { name: 'Zapisz' }).click();
    await expect(v.panel.getByRole('heading', { name: 'Anna Kowalska-Nowak' })).toBeVisible();
  });

  test('kobieta ma pole na nazwisko panieńskie, pokazywane jako „z domu”', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('żona', 'Anna Kowalska');
    await v.openPanel();
    await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await v.panel.getByLabel('Nazwisko panieńskie').fill('Nowak');
    await v.panel.getByRole('button', { name: 'Zapisz' }).click();
    await expect(v.panel.getByText('z domu Nowak')).toBeVisible();
    const anna = (await v.saved()).nodes!.find(n => n.label === 'Anna Kowalska') as SeedPerson & { maidenName?: string };
    expect(anna.maidenName).toBe('Nowak');

    // Men have no such field.
    await v.panel.getByRole('button', { name: 'Edytuj dane' }).click();
    await v.panel.getByLabel('Płeć').selectOption('male');
    await expect(v.panel.getByLabel('Nazwisko panieńskie')).toHaveCount(0);
    await v.panel.getByRole('button', { name: 'Anuluj' }).click();
  });

  test('nową matkę można dodać od razu z nazwiskiem panieńskim', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.search('Zenon');
    await v.openPanel();
    await v.panel.getByRole('button', { name: 'Dodaj rodzica', exact: true }).click();
    await v.panel.getByRole('combobox', { name: 'Imię' }).fill('Helena');
    await v.panel.getByLabel('Nazwisko', { exact: true }).fill('Obca');
    await v.panel.getByLabel('Nazwisko panieńskie').fill('Wiśniewska');
    await v.panel.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(v.panelList('parent')).toHaveText(['Helena ObcaOdłącz']);
    const helena = (await v.saved()).nodes!.find(n => n.label === 'Helena Obca') as SeedPerson & { maidenName?: string };
    expect(helena.maidenName).toBe('Wiśniewska');
  });
});
