import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
});
test.afterEach(async ({ page }) => {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

const still = (page: Page) => page.waitForTimeout(600);
const next = (page: Page) => page.locator('.panel-foot .primary').click();
const solid = (page: Page) => page.locator('.army:not(.ghost)');

test('walks through the whole setup, survives a reload, and works offline', async ({ page, context }) => {
  const titles = ['Board and Fellowship', 'Companions and Rings', 'Dwarves', 'Elves', 'Gondor', 'The North', 'Rohan', 'Isengard', 'Sauron', 'Southrons & Easterlings', 'Political Track', 'Cards and Hunt tiles', 'Dice'];
  for (const t of titles) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t);
    await next(page);
  }
  await expect(page.getByTestId('ready')).toBeVisible();
  await expect(solid(page)).toHaveCount(35);
  const row = (n: string) => page.getByRole('row', { name: new RegExp(`^${n}`) });
  await expect(row('Sauron').locator('td')).toHaveText(['30', '12']);
  await expect(row('Gondor').locator('td')).toHaveText(['10', '10']);

  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(solid(page)).toHaveCount(35);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('ready')).toBeVisible();
  await context.setOffline(false);
});

test('places an army from the list or the map, and undo takes it back', async ({ page }) => {
  await page.getByRole('button', { name: 'Step 3: Free Peoples armies' }).click();
  await page.getByRole('tab', { name: 'Gondor' }).click();
  await still(page);
  await expect(page.locator('.army.ghost')).toHaveCount(4);
  await page.locator('[data-region=dol_amroth]').click();
  await expect(page.getByRole('checkbox', { name: /Dol Amroth/ })).toBeChecked();
  await page.getByRole('checkbox', { name: /Pelargir/ }).click();
  await expect(solid(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(solid(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Place the other 3, then The North' })).toBeVisible();
});

test('will not finish while an army is missing', async ({ page }) => {
  await page.getByRole('button', { name: 'Step 7: Dice' }).click();
  await expect(page.getByRole('button', { name: 'Finish setup' })).toBeDisabled();
  await expect(page.getByText('35 starting armies are not on the map yet')).toBeVisible();
});

test('finds a region and shows its open and blocked borders', async ({ page }) => {
  await page.getByRole('button', { name: 'Find a region' }).click();
  await page.getByLabel('Region name').fill('lorien');
  await page.keyboard.press('Enter');
  const card = page.getByTestId('region-card');
  await expect(card.getByRole('heading')).toHaveText('Lórien');
  await expect(card.locator('.ways button')).toHaveText(['Dimrill Dale', 'Parth Celebrant']);
  await expect(card.locator('.no-ways')).toContainText('Moria, North Dunland');
  await expect(page.locator('.cell.next')).toHaveCount(2);
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeHidden();
});

test('dragging and zooming the map never selects a region', async ({ page }) => {
  await still(page);
  const map = page.getByTestId('map');
  const b = (await map.boundingBox())!;
  const scale = async () => Number(await map.getAttribute('data-scale'));
  const from = await scale();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 90, b.y + b.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId('region-card')).toBeHidden();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  expect(await scale()).toBeGreaterThan(from);
  await page.getByRole('button', { name: 'Show the whole map' }).click();
  await still(page);
  expect(await scale()).toBeLessThan(from);
});

test('two fingers zoom the map', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only');
  await still(page);
  await page.getByRole('button', { name: 'Show the whole map' }).click();
  await still(page);
  const map = page.getByTestId('map');
  const before = Number(await map.getAttribute('data-scale'));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', gap: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195 - gap, y: 200 }, { x: 195 + gap, y: 200 }] });
  await touch('touchStart', 30);
  for (const g of [45, 60, 75, 90]) await touch('touchMove', g);
  await touch('touchEnd', 0);
  expect(Number(await map.getAttribute('data-scale'))).toBeGreaterThan(before * 2);
  await expect(page.getByTestId('region-card')).toBeHidden();
});

test('a new game asks first', async ({ page }) => {
  await next(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Keep this game' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Start a new game' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Board and Fellowship');
});
