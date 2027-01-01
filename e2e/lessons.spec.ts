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
const open = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const lesson = (page: Page) => page.getByTestId('lesson');
const onward = (page: Page) => page.locator('.lesson-foot .primary');

for (const side of ['Free Peoples', 'The Shadow']) {
  test(`every lesson can be read from start to end: ${side}`, async ({ page }) => {
    await page.getByRole('button', { name: new RegExp(`^${side}`) }).click();
    await open(page, 'Learn the game');
    await onward(page).click();
    const titles = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const title = await lesson(page).locator('h3').innerText();
      titles.add(title);
      // No picture is wider than its page, at the largest text too.
      for (const size of ['', '125%']) {
        await page.evaluate((v) => { document.documentElement.style.fontSize = v; }, size);
        const wide = await page.evaluate(() => { const b = document.querySelector('.lesson-body')!, r = b.getBoundingClientRect().right; return [...b.querySelectorAll('.lp *')].filter((e) => e.getBoundingClientRect().right > r + 1).map((e) => e.outerHTML.slice(0, 80)); });
        expect(wide, `${title} ${size}`).toEqual([]);
      }
      if ((await onward(page).innerText()) === 'Done') break;
      await onward(page).click();
      await expect(lesson(page).locator('h3')).not.toHaveText(title);
    }
    expect(titles.size).toBe(21);
    await onward(page).click();
    await expect(lesson(page)).toHaveCount(0);
  });
}

test('lessons remember where you were, and open from each place that offers them', async ({ page }) => {
  await open(page, 'Learn the game');
  await open(page, 'Start');
  await open(page, 'Next');
  await expect(lesson(page).locator('h3')).toHaveText('Four ways to win');
  await open(page, 'Close');
  await page.reload();
  await open(page, 'Learn the game');
  await expect(lesson(page).getByLabel('2 of 3 read')).toBeVisible();
  await open(page, 'Go on learning');
  await expect(lesson(page).locator('h3')).toHaveText('Know these at a glance');
  await open(page, 'Close');
  // Before turn 1.
  await open(page, 'Skip setup');
  await open(page, 'See a sample first turn');
  await expect(lesson(page)).toContainText('You roll these four');
  await open(page, 'Done');
  // In the guide: the lessons on top, and a picture in each chapter.
  await open(page, 'How to play');
  await page.getByTestId('guide').getByRole('button', { name: 'Battles' }).click();
  await expect(page.getByTestId('guide').locator('.lp-steps')).toBeVisible();
  await page.locator('.learn').getByRole('button', { name: /^Quick refresher/ }).click();
  await expect(lesson(page)).toContainText('The game on one page');
  await page.getByRole('dialog', { name: 'Quick refresher' }).getByLabel('Close').click();
  await page.getByRole('dialog', { name: 'How to play' }).getByLabel('Close').click();
  // From the reminder during play.
  await open(page, 'Start turn 1');
  await open(page, 'Keep Gandalf the Grey');
  await open(page, 'Show me');
  await expect(lesson(page).locator('.lp')).toBeVisible();
  await open(page, 'Close');
  // And after a break.
  await page.evaluate(() => localStorage.setItem('wotr.lastUsed', String(Date.now() - 3 * 86_400_000)));
  await page.reload();
  await open(page, 'Quick refresher');
  await open(page, 'Next');
  await expect(lesson(page).locator('h3')).toHaveText('Eight rules easy to miss');
});
