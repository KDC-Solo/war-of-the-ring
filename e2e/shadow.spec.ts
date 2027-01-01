import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: /^The Shadow/ }).click();
  for (let i = 0; i < 13; i++) await page.locator('.panel-foot .primary').click();
});
test.afterEach(async ({ page }) => {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
const id = (page: Page) => page.locator('.panel-body').getAttribute('data-testid');
const go = (page: Page) => page.locator('.panel-foot .primary').click();
const tap = (page: Page, region: string) => page.locator(`[data-region=${region}]`).dispatchEvent('click');
const useDie = (page: Page, name: string) => page.getByRole('group', { name: 'Your dice' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
/** Get past the other side's moves until it is my turn, rolling these dice when asked. */
async function toMyTurn(page: Page, dice: string[]) {
  for (let i = 0; i < 40; i++) {
    const at = await id(page);
    if (at === 'your-turn') return;
    if (at === 'roll') {
      if (await page.getByText('red Action').count()) { for (let k = 0; await page.locator('.slot').count(); k++) await page.locator('.face-keys').getByRole('button', { name: dice[k % dice.length]!, exact: true }).click(); await page.getByRole('button', { name: 'Use these' }).click(); }
      else await page.getByRole('button', { name: 'Roll for me' }).click();
    } else if (at === 'rival-move' || at === 'my-move') await go(page);
    else { const c = page.locator('.choices .btn').first(); if (await c.count()) await c.click(); else await page.locator('.panel-foot .btn').first().click(); }
  }
  throw new Error('It never became my turn');
}

test('starts as the Shadow, hunts, and sees the Free Peoples move', async ({ page }) => {
  await expect(page.getByTestId('ready')).toContainText('You play the Shadow');
  await go(page);
  await expect(page.locator('.panel-body h1')).toHaveText('How many dice do you set aside to hunt?');
  await expect(page.getByText('Draw 1 Character card.')).toBeVisible();
  await page.locator('.choices .btn', { hasText: '1' }).first().click();
  await expect(page.getByText('6 red Action dice')).toBeVisible();
  await toMyTurn(page, ['Character', 'Army', 'Muster', 'Muster', 'Event', 'Muster/Army']);
  await expect(page.getByTestId('score')).toContainText('Their points');
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByTestId('history').getByRole('button', { name: 'Free Peoples', exact: true })).toBeVisible();
});

test('goes to war, brings Saruman and flies the Nazgûl', async ({ page }) => {
  await go(page);
  const dice = ['Muster', 'Muster', 'Character', 'Muster', 'Character', 'Muster', 'Army'];
  await toMyTurn(page, dice);
  await useDie(page, 'Muster');
  await page.getByRole('button', { name: 'Move a nation towards war' }).click();
  await page.getByRole('button', { name: 'Isengard', exact: true }).click();
  await go(page);
  await expect(page.getByTestId('todo')).toContainText('move the Isengard counter down to At War');
  await expect(page.getByRole('img', { name: 'Isengard: third box to At War' })).toBeVisible();
  await toMyTurn(page, dice);
  await useDie(page, 'Muster');
  await page.getByRole('button', { name: 'Bring in a Minion' }).click();
  await page.getByRole('button', { name: 'Place in Orthanc' }).click();
  await expect(page.locator('[data-piece=orthanc] .person')).toHaveCount(1);
  await toMyTurn(page, dice);
  await useDie(page, 'Character');
  await page.getByRole('button', { name: 'Move Nazgûl and Minions' }).click();
  await page.getByRole('button', { name: /1 Nazgûl.*Minas Morgul/s }).click();
  await tap(page, 'rivendell');
  await expect(page.getByRole('status')).toContainText('cannot enter a Stronghold');
  await tap(page, 'fords_of_bruinen');
  await page.getByRole('button', { name: /1 Nazgûl.*Morannon/s }).click();
  await tap(page, 'trollshaws');
  await expect(page.locator('.arrow-line')).toHaveCount(2);
  await go(page);
  await expect(page.locator('[data-piece=fords_of_bruinen] .army')).toHaveCount(1);
  await expect(page.locator('[data-piece=trollshaws] .army')).toHaveCount(1);
});

test('the Nazgûl can fly from the very first turn', async ({ page }) => {
  await go(page);
  await toMyTurn(page, ['Character']);
  const kind = page.getByRole('button', { name: 'Move Nazgûl and Minions' });
  if (!(await kind.count())) await useDie(page, 'Character');
  await kind.click();
  await page.getByRole('button', { name: /1 Nazgûl.*Minas Morgul/s }).click();
  await tap(page, 'trollshaws');
  await go(page);
  await expect(page.locator('[data-piece=trollshaws] .army')).toHaveCount(1);
});

test('tapping a place under "Change your board to match" points it out on the map', async ({ page }) => {
  await go(page);
  // On to the first move of the Free Peoples that changes an army.
  const place = page.getByTestId('rival-move').locator('.todo-region button');
  for (let i = 0; i < 80 && !(await place.count()); i++) {
    const at = await id(page);
    if (at === 'roll') await page.getByRole('button', { name: 'Roll for me' }).click();
    else if (at === 'rival-move' || at === 'my-move') await go(page);
    else if (at === 'your-turn') {
      const aside = page.getByRole('button', { name: 'Set the die aside' });
      if (!(await aside.count())) await page.getByRole('group', { name: 'Your dice' }).getByRole('button').first().click();
      await aside.click();
      await go(page);
    } else { const c = page.locator('.choices .btn').first(); if (await c.count()) await c.click(); else await page.locator('.panel-foot .btn').first().click(); }
  }
  const first = place.first(), name = (await first.locator('b').evaluate((b) => b.lastChild!.textContent))!; // a move points at where it ends
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  const region = await page.locator('[data-spot]').getAttribute('data-spot');
  await expect(page.locator(`[data-region=${region}] title`)).toHaveText(name);
  // It is on screen, above the panel.
  await expect.poll(async () => {
    const r = (await page.locator('.spot-line').boundingBox())!, m = (await page.getByTestId('map').boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2;
    return x > m.x && x < m.x + m.width && y > m.y && y < m.y + m.height;
  }).toBe(true);
  await expect(page.locator('.arrow-line').or(page.locator('.cell.lit')).first()).toBeAttached();
  await first.click();
  await expect(page.locator('[data-spot]')).toHaveCount(0);
});
