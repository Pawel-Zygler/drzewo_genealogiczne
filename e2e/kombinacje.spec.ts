import { expect, test } from '@playwright/test';
import { KOWALSCY, openView } from './helpers';

// Family situations that really happen: second marriages, half-siblings,
// single parents, a child added to the wrong family by mistake.

test.describe('Wokół osoby: kombinacje rodzinne', () => {
  test('dziecko z małżonką: oboje rodzice i rodzeństwo', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.addNewRelative('child', 'Kuba Kowalski', { gender: 'male', coParent: 'Anna Kowalska' });
    await v.closePanel();
    await expect(v.band('child').getByRole('button')).toHaveCount(2);
    await v.goTo('syn', 'Kuba Kowalski');
    await expect(v.card('ojciec', 'Jan Kowalski (Ty)')).toBeVisible();
    await expect(v.card('matka', 'Anna Kowalska')).toBeVisible();
    await expect(v.card('siostra', 'Ola Kowalska')).toBeVisible();
  });

  test('drugie małżeństwo: dzieci pogrupowane według drugiego rodzica, przyrodnie rodzeństwo', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.addNewRelative('spouse', 'Iza Druga', { gender: 'female' });
    await v.addNewRelative('child', 'Basia z Izą', { gender: 'female', coParent: 'Iza Druga' });
    await v.addNewRelative('child', 'Tomek', { gender: 'male', coParent: '— nieznany —' });
    await v.closePanel();

    await expect(v.band('spouse')).toHaveAccessibleName('Małżonkowie');
    await expect(v.band('spouse').getByRole('button')).toHaveCount(2);
    const groups = v.band('child').locator('.ff-group');
    await expect(groups).toHaveCount(3);
    await expect(groups.filter({ hasText: 'z: Anna Kowalska' })).toContainText('Ola Kowalska');
    await expect(groups.filter({ hasText: 'z: Iza Druga' })).toContainText('Basia z Izą');
    await expect(groups.filter({ hasText: 'drugi rodzic nieznany' })).toContainText('Tomek');

    await v.goTo('córka', 'Basia z Izą');
    await expect(v.band('parent').getByRole('button')).toHaveCount(2);
    await expect(v.card('matka', 'Iza Druga')).toBeVisible();
    await expect(v.card('siostra', 'Ola Kowalska')).toBeVisible();
    await expect(v.card('brat', 'Tomek')).toBeVisible();

    await v.goTo('siostra', 'Ola Kowalska');
    await expect(v.card('matka', 'Iza Druga')).toHaveCount(0);
    await expect(v.card('siostra', 'Basia z Izą')).toBeVisible();
  });

  test('nowe rodzeństwo dostaje tych samych rodziców', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.goTo('córka', 'Ola Kowalska');
    await v.openPanel();
    await v.addNewRelative('sibling', 'Zosia Kowalska', { gender: 'female' });
    await v.closePanel();
    await v.goTo('siostra', 'Zosia Kowalska');
    await expect(v.card('ojciec', 'Jan Kowalski (Ty)')).toBeVisible();
    await expect(v.card('matka', 'Anna Kowalska')).toBeVisible();
    await v.goTo('ojciec', 'Jan Kowalski (Ty)');
    await expect(v.band('child').getByRole('button')).toHaveCount(2);
  });

  test('rodzice dodani po kolei, a potem połączeni jako małżeństwo', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.addNewRelative('parent', 'Stanisław Kowalski', { gender: 'male' });
    await v.addNewRelative('parent', 'Helena Kowalska', { gender: 'female' });
    // Two parents: no room for a third.
    await expect(v.panel.getByRole('button', { name: 'Dodaj rodzica' })).toBeDisabled();
    await v.closePanel();

    await v.goTo('ojciec', 'Stanisław Kowalski');
    await v.openPanel();
    await v.linkExisting('spouse', 'Helena Kowalska');
    await v.closePanel();
    await expect(v.card('żona', 'Helena Kowalska')).toBeVisible();
    await expect(v.card('syn', 'Jan Kowalski (Ty)')).toBeVisible();

    await v.goTo('syn', 'Jan Kowalski (Ty)');
    await v.goTo('córka', 'Ola Kowalska');
    await expect(v.kinship.locator('.ff-path')).toContainText('córka');
    await v.search('Helena');
    await expect(v.kinship.locator('.ff-path li')).toHaveText([/Jan Kowalski/, /matka\s*Helena Kowalska/]);
  });

  test('samotny rodzic z dzieckiem', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.search('Zenon');
    await v.openPanel();
    await v.addNewRelative('child', 'Kasia', { gender: 'female' });
    await expect(v.panel.getByLabel('Drugi rodzic')).toHaveCount(0);
    await v.closePanel();
    await v.goTo('córka', 'Kasia');
    await expect(v.band('parent').getByRole('button')).toHaveCount(1);
    await v.openPanel();
    await expect(v.panel.getByRole('button', { name: 'Dodaj rodzica' })).toBeEnabled();
  });

  test('lista „Ktoś już w drzewie” pomija niemożliwe połączenia', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    // Jan's daughter cannot be his parent, his wife is already linked.
    expect(await v.existingCandidates('parent')).toEqual(['Zenon Obcy']);
    expect(await v.existingCandidates('spouse')).toEqual(['Zenon Obcy']);
    await v.closePanel();

    await v.goTo('córka', 'Ola Kowalska');
    await v.openPanel();
    await expect(v.panel.getByRole('button', { name: 'Dodaj rodzica' })).toBeDisabled();
    // Her parents cannot be her children.
    expect(await v.existingCandidates('child')).toEqual(['Zenon Obcy']);
  });

  test('dziecko dopisane do złej rodziny można całkiem odłączyć', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.addNewRelative('child', 'Pomyłka', { gender: 'male', coParent: 'Anna Kowalska' });
    await v.unlink('child', 'Pomyłka');
    await v.closePanel();
    await v.goTo('żona', 'Anna Kowalska');
    await v.openPanel();
    await v.unlink('child', 'Pomyłka');
    await v.closePanel();

    await v.goTo('córka', 'Ola Kowalska');
    await expect(v.card('brat', 'Pomyłka')).toHaveCount(0);
    await expect(v.band('sibling').getByRole('button')).toHaveCount(0);
    await v.search('Pomyłka');
    await expect(page.getByText('Ta osoba nie ma jeszcze w drzewie żadnych krewnych.')).toBeVisible();
  });

  test('rozwód: małżeństwo znika, dzieci zostają przy obojgu', async ({ page }) => {
    const v = await openView(page, KOWALSCY);
    await v.openPanel();
    await v.unlink('spouse', 'Anna Kowalska');
    await v.closePanel();
    await expect(v.band('spouse')).toHaveCount(0);
    await v.goTo('córka', 'Ola Kowalska');
    await expect(v.band('parent').getByRole('button')).toHaveCount(2);
  });
});
