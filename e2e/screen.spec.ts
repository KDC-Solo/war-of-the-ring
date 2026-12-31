import { expect, test } from '@playwright/test';

test('goes full screen and back', async ({ page, isMobile }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  if (isMobile) await button('Menu').click();
  await button('Full screen').click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await button('Leave full screen').click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(false);
});

test('offers to install when the browser allows it', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(e, { prompt: async () => { (window as { asked?: boolean }).asked = true; }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
    window.dispatchEvent(e);
  });
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Install this app' }).click();
  expect(await page.evaluate(() => (window as { asked?: boolean }).asked)).toBe(true);
  await expect(page.getByRole('button', { name: 'Install this app' })).toHaveCount(0);
});

test('shows an iPad how to put it on the Home Screen, and says nothing once it is there', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    Object.defineProperty(navigator, 'standalone', { get: () => localStorage.getItem('pretend') === 'app' });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByTestId('screen-menu')).toContainText('Add to Home Screen');
  await page.evaluate(() => localStorage.setItem('pretend', 'app'));
  await page.reload();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByTestId('screen-menu')).not.toContainText('Add to Home Screen');
});

test('says when a new version is ready, but not on the first visit', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const notice = page.getByRole('button', { name: /New version ready/ });
  await page.waitForTimeout(400);
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await page.evaluate(() => { navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); });
  await expect(notice).toBeVisible();
  await notice.click();
  await expect(notice).toHaveCount(0);
});
