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
  const titles = ['Board and Fellowship', 'Companions and Rings', 'Dwarves', 'Elves', 'Gondor', 'The North', 'Rohan', 'Isengard', 'Sauron', 'Southrons & Easterlings', 'Political Track', 'Cards', 'Dice'];
  for (const t of titles) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t);
    await next(page);
  }
  await expect(page.getByTestId('ready')).toBeVisible();
  await expect(solid(page)).toHaveCount(35);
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
  const map = page.getByTestId('map');
  const b = (await map.boundingBox())!;
  const scale = async () => Number(await map.getAttribute('data-scale'));
  // How large the whole map (1116 by 890) is drawn in this window.
  const whole = Math.min(b.width / 1116, b.height / 890);
  // The first step glides to Rivendell. Measure once it is there.
  await expect.poll(scale).toBeGreaterThan(whole * 1.1);
  const from = await scale();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 90, b.y + b.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId('region-card')).toBeHidden();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(scale).toBeGreaterThan(from);
  await page.getByRole('button', { name: 'Show the whole map' }).click();
  // The map glides there; a slow machine takes longer.
  await expect.poll(scale).toBeCloseTo(whole, 2);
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
  await expect.poll(async () => Number(await map.getAttribute('data-scale'))).toBeGreaterThan(before * 2);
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

test('the map follows the finger, even when all of it is on screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only');
  await still(page);
  const cdp = await page.context().newCDPSession(page);
  const place = async () => (await page.locator('[data-region=rivendell]').boundingBox())!;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const settled = async () => { for (let last = ''; ;) { await page.waitForTimeout(200); const at = JSON.stringify(await place()); if (at === last) return; last = at; } };
  const drag = async (dx: number, dy: number) => {
    const a = await place();
    await touch('touchStart', 200, 220);
    for (let i = 1; i <= 10; i++) await touch('touchMove', 200 + (dx * i) / 10, 220 + (dy * i) / 10);
    // While the finger is still down the picture has already moved.
    await settled();
    const mid = await place();
    await touch('touchEnd');
    await settled();
    const b = await place();
    expect(Math.abs(mid.x - b.x) + Math.abs(mid.y - b.y)).toBeLessThan(2); // the redrawn map sits exactly where the picture was
    return [b.x - a.x, b.y - a.y];
  };
  await page.getByRole('button', { name: 'Show the whole map' }).click();
  await settled();
  const [x, y] = await drag(70, 40);
  expect(Math.abs(x! - 70)).toBeLessThan(3);
  expect(Math.abs(y! - 40)).toBeLessThan(3);
  // Close up, two long drags in a row, further than the picture reaches.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  for (const by of [-150, -150]) expect(Math.abs((await drag(by, 0))[0]! - by)).toBeLessThan(3);
  await expect(page.getByTestId('region-card')).toHaveCount(0);
});

test('setup can be skipped at once or halfway, and undo brings it back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^The Shadow/ }).click();
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByTestId('ready')).toContainText('You play the Shadow');
  await expect(page.locator('[data-piece=orthanc] .army')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await expect(page.getByTestId('setup')).toBeVisible();
  for (let i = 0; i < 4; i++) await next(page);
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByTestId('ready')).toContainText('You play the Shadow');
  await next(page);
  await expect(page.locator('.panel-body h1')).toHaveText('How many dice do you set aside to hunt?');
});
