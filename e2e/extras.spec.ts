import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  for (let i = 0; i < 14; i++) await page.locator('.panel-foot .primary').click();
});
test.afterEach(async ({ page }) => {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
const id = (page: Page) => page.locator('.panel-body').getAttribute('data-testid');
/** Play on, setting dice aside, until `stop` holds. */
async function play(page: Page, stop: () => Promise<boolean>, most = 40) {
  for (let i = 0; i < most && !(await stop()); i++) {
    const at = await id(page);
    if (at === 'roll') await page.getByRole('button', { name: 'Roll for me' }).click();
    else if (at === 'rival-move' || at === 'my-move') await page.locator('.panel-foot .primary').click();
    else if (at === 'your-turn') {
      if (!(await page.locator('.kinds button').count())) await page.locator('.dice-row-pick button').first().click();
      await page.getByRole('button', { name: 'Set the die aside' }).click();
      await page.locator('.panel-foot .primary').click();
    } else {
      const c = page.locator('.choices .btn').first();
      if (await c.count()) await c.click(); else await page.locator('.panel-foot .btn').first().click();
    }
  }
  expect(await stop()).toBe(true);
}
const shadowMoved = (page: Page) => async () => (await id(page)) === 'rival-move';
const open = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('the history lists every action, and a tap shows its details and its place on the map', async ({ page }) => {
  let n = 0;
  await play(page, async () => (await id(page)) === 'rival-move' && ++n > 3);
  await open(page, 'History');
  const list = page.getByTestId('history');
  await expect(list.getByRole('heading', { name: 'Turn 1' })).toBeVisible();
  await list.getByRole('button', { name: 'The Shadow' }).click();
  await expect(list.locator('li > button.free')).toHaveCount(0);
  const first = list.locator('li > button.shadow').last(), title = await first.locator('b').innerText();
  await first.click();
  await expect(page.getByTestId('story').getByRole('heading').first()).toHaveText(title);
  await page.getByRole('button', { name: 'Later' }).click();
  await page.getByRole('button', { name: 'All events' }).click();
  await list.getByRole('button', { name: 'All', exact: true }).click();
  await list.getByRole('button', { name: /The turn begins/ }).last().click();
  await expect(page.getByTestId('story')).toContainText('sets aside');
  // Find an event with a place, and look at it on the map.
  const show = page.getByRole('button', { name: 'Show it on the map' });
  for (let i = 0; i < 12 && !(await show.count()); i++) { const later = page.getByRole('button', { name: 'Later' }); if (await later.isDisabled()) break; await later.click(); }
  if (await show.count()) { await show.click(); await expect(page.locator('.past')).toBeVisible(); await page.locator('.past').click(); await expect(page.locator('.past')).toHaveCount(0); }
});

test('suggests a move and can carry it out', async ({ page }) => {
  await play(page, async () => (await id(page)) === 'your-turn');
  const before = await page.locator('.dice-row-pick .face').count();
  await open(page, 'Suggest a move');
  const hint = page.getByTestId('hint');
  await expect(hint).toContainText('The app would');
  await hint.getByRole('button', { name: 'Do this' }).click();
  await expect(hint).toHaveCount(0);
  await play(page, async () => ['your-turn', 'roll'].includes((await id(page))!) );
  if ((await id(page)) === 'your-turn') expect(await page.locator('.dice-row-pick .face').count()).toBeLessThanOrEqual(before);
});

test('text size, night colours and staying awake are remembered', async ({ page }) => {
  await page.evaluate(() => { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { (window as { asked?: number }).asked = ((window as { asked?: number }).asked ?? 0) + 1; return { released: false, release: async () => {}, addEventListener() {} }; } } }); });
  await open(page, 'Menu');
  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await page.getByRole('button', { name: 'Larger' }).click();
  expect(await size()).toBe(20);
  await page.getByRole('switch', { name: /Keep the screen awake/ }).click();
  await expect.poll(() => page.evaluate(() => (window as { asked?: number }).asked)).toBe(1);
  await page.getByRole('switch', { name: 'Night colours' }).click();
  await page.reload();
  expect(await size()).toBe(20);
  // Nothing sticks out sideways with the largest text.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => innerWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.locator('.score').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await open(page, 'Menu');
  await expect(page.getByRole('switch', { name: /Keep the screen awake/ })).toHaveAttribute('aria-checked', 'true');
});

test('keeps a named copy, exports to a file and brings it back', async ({ page }) => {
  await play(page, shadowMoved(page));
  const title = await page.locator('.panel-body h1').innerText();
  await open(page, 'Menu');
  await page.getByLabel('Name for this save').fill('Before the storm');
  await open(page, 'Save a copy');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export to a file' }).click()]);
  const path = await file.path();
  await open(page, 'Close');
  await page.locator('.panel-foot .primary').click();
  await play(page, async () => (await page.locator('.panel-body h1').innerText()) !== title);
  await open(page, 'Menu');
  await page.getByTestId('saves').getByRole('button', { name: 'Open' }).first().click();
  await open(page, 'Open it');
  await expect(page.locator('.panel-body h1')).toHaveText(title);
  // The same from the file, on a device that has nothing yet.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await open(page, 'Menu');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"v":1}') });
  await expect(page.getByRole('status')).toContainText('not a War of the Ring game');
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.locator('.panel-body h1')).toHaveText(title);
});

test('explains the rules, reminds at each step once, and welcomes back after a break', async ({ page }) => {
  await play(page, async () => (await id(page)) === 'your-turn');
  await expect(page.getByTestId('reminder')).toContainText('Remember');
  await page.getByRole('button', { name: 'More in How to play' }).click();
  await page.getByRole('searchbox').fill('stop sign');
  await expect(page.getByTestId('guide')).toContainText('keeps you where you are');
  await open(page, 'Close');
  await play(page, shadowMoved(page));
  await play(page, async () => (await id(page)) === 'your-turn');
  await expect(page.getByTestId('reminder')).not.toContainText('Remember');
  await page.evaluate(() => localStorage.setItem('wotr.lastUsed', String(Date.now() - 26 * 3600_000)));
  await page.reload();
  const hello = page.getByRole('dialog', { name: 'Welcome back' });
  await expect(hello).toContainText(/yesterday|days ago/);
  await hello.getByRole('button', { name: 'Go on playing' }).click();
  await expect(hello).toHaveCount(0);
});

test('a broken game shows a way out instead of an empty page', async ({ page }) => {
  await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('wotr.game.v1')!); g.past = [{ turn: 1, side: 0, title: 'Damaged' }]; localStorage.setItem('wotr.game.v1', JSON.stringify(g)); });
  await page.reload();
  await open(page, 'History');
  await expect(page.getByRole('alert')).toContainText('Your game is still saved');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Keep the game as a file' }).click()]);
  expect(file.suggestedFilename()).toBe('war-of-the-ring-rescued.json');
  await page.getByRole('button', { name: 'Load it again' }).click();
  await expect(page.locator('.app')).toBeVisible();
  expect(errors.length).toBeGreaterThan(0);
  errors.length = 0;
});

test('the nations are always in view, and a tap shows the Political Track', async ({ page }) => {
  const row = page.getByTestId('nations');
  await expect(page.getByRole('img', { name: 'Elven Rings: 3 with you, 0 with the Shadow, 0 used up' })).toBeVisible();
  await play(page, async () => (await row.count()) > 0);
  await expect(row).toHaveAccessibleName(/The North: top box, Passive.*Elves|Elves: top box, Active/);
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'Political Track' });
  await expect(sheet.locator('.pol-n')).toHaveCount(8);
  await expect(sheet.getByText('Counter: black snake on red')).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toHaveCount(0);
});

test('the Fellowship is always in view, and a tap tells more', async ({ page }) => {
  const row = page.getByTestId('fellowship');
  await play(page, async () => (await id(page)) === 'your-turn');
  await expect(row).toContainText(/Fellowship, hidden.*Rivendell \+0.*Gandalf.*7 of 7.*\d+% found/s);
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'The Fellowship' });
  await expect(sheet.getByRole('img', { name: 'Fellowship Track: Progress counter on 0, Hidden side up. Corruption counter on 0' })).toBeVisible();
  await expect(sheet.getByText('10 more steps')).toBeVisible();
  await expect(sheet.locator('.fellow-list li')).toHaveCount(7);
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toHaveCount(0);
});

test('after an undo it says which places to put back', async ({ page }) => {
  let place = '';
  // The Shadow may move twice in a row. Wait for a move that is followed by something of yours.
  for (let i = 0; i < 20; i++) {
    await play(page, async () => (await id(page)) === 'rival-move' && (await page.locator('.todo-region').count()) > 0);
    // A place that a later line changes again says how it stands only there, so look at the whole list.
    await expect(page.getByTestId('todo')).toContainText(/(Take off|Put on|Move).*Now/s);
    place = (await page.locator('.todo-region .todo-text > b').first().evaluate((b) => b.firstChild!.textContent))!;
    await page.locator('.panel-foot .primary').click();
    if ((await id(page)) === 'your-turn') break;
  }
  await open(page, 'Undo');
  await open(page, 'Take it back');
  await expect(page.getByText('Your board already matches.')).toBeVisible();
  await open(page, 'Undo');
  await open(page, 'Take it back');
  await expect(page.getByRole('heading', { name: 'Put your board back to this' })).toBeVisible();
  await expect(page.getByTestId('todo')).toContainText(place);
  // Still there after the app was closed.
  await page.reload();
  await expect(page.getByTestId('todo')).toContainText(place);
});
