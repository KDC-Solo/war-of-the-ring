import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
/** Start from a finished setup, so each test goes straight to the game. */
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  for (let i = 0; i < 13; i++) await page.locator('.panel-foot .primary').click();
  await expect(page.getByTestId('ready')).toBeVisible();
});
test.afterEach(async ({ page }) => {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

const body = (page: Page) => page.locator('.panel-body');
const go = (page: Page) => page.locator('.panel-foot .primary').click();
/** Get past whatever is asked until it is your turn with these dice. */
async function toMyTurn(page: Page, dice: string[] = ['Character', 'Muster', 'Will of the West', 'Event']) {
  for (let i = 0; i < 40; i++) {
    const id = await body(page).getAttribute('data-testid');
    if (id === 'your-turn') return;
    if (id === 'roll') {
      if (await page.getByText('blue Action').count()) { for (const d of dice) await page.locator('.face-keys').getByRole('button', { name: d, exact: true }).click(); await page.getByRole('button', { name: 'Use these' }).click(); }
      else await page.getByRole('button', { name: 'Roll for me' }).click();
    } else if (id === 'rival-move' || id === 'my-move') await go(page);
    else await answer(page);
  }
  throw new Error('It never became my turn');
}
async function answer(page: Page) {
  const h = await body(page).locator('h1').innerText(), choice = page.locator('.choices .btn').first();
  if (await choice.count()) await choice.click(); else return page.locator('.panel-foot .btn').first().click();
  const foot = page.locator('.panel-foot .primary');
  if ((await body(page).locator('h1').innerText()) === h && await foot.count() && await foot.isEnabled()) await foot.click();
}
const useDie = (page: Page, name: string) => page.getByRole('group', { name: 'Your dice' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
const tap = (page: Page, id: string) => page.locator(`[data-region=${id}]`).dispatchEvent('click');

test('says who owns what in the menu', async ({ page }) => {
  // Search engines show these two: never as if it were the publisher's own.
  await expect(page).toHaveTitle(/^Unofficial/);
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /unofficial.*You need the board game/);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByText('© 2026 Ian Dela Cruz. All rights reserved.')).toBeVisible();
  await page.getByText('Future expansions').click();
  await expect(page.getByText('This app plays the base game.')).toBeVisible();
  await page.getByText('Copyright, credits and privacy').click();
  await expect(page.getByText('needs written permission')).toBeVisible();
});

test('offers three levels and starts on Normal', async ({ page }) => {
  const level = (name: string) => page.getByRole('group', { name: 'How strong is the Shadow?' }).getByRole('button', { name });
  await expect(level('Normal')).toHaveAttribute('aria-pressed', 'true');
  await level('Easy').click();
  await go(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('wotr.game.v1')!).skill)).toBe('easy');
});

test('starts the first turn, takes real dice, and moves the Fellowship', async ({ page }) => {
  await go(page);
  await expect(page.getByText('Draw 1 Character card.')).toBeVisible();
  await toMyTurn(page);
  await useDie(page, 'Character');
  await page.getByRole('button', { name: 'Move the Fellowship' }).click();
  await go(page);
  await expect(page.getByTestId('fellowship')).toContainText('+1');
  // One stray tap takes nothing back.
  await page.getByRole('button', { name: 'Undo' }).click();
  const sure = page.getByRole('dialog', { name: 'Undo your last step?' });
  await expect(sure).toContainText(/The Fellowship moves|Your dice|Going on/);
  await sure.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByTestId('fellowship')).toContainText('+1');
  await page.getByRole('button', { name: 'Undo' }).click();
  await sure.getByRole('button', { name: 'Take it back' }).click();
  await expect(page.getByTestId('fellowship')).toContainText('+0');
});

test('shows the Shadow’s move and what to change on the board, and survives a reload', async ({ page }) => {
  await go(page);
  await toMyTurn(page);
  await useDie(page, 'Event');
  await page.getByRole('button', { name: 'Draw an Event card' }).click();
  await page.getByRole('button', { name: 'Strategy deck' }).click();
  await go(page);
  // First your own move, on a page of its own.
  const mine = page.getByTestId('my-move');
  await expect(mine.locator('h1')).toHaveText('You draw an Event card');
  await expect(mine.getByTestId('todo')).toHaveText(/^Change your board to matchDraw 1 Strategy card\.$/);
  await expect(mine.getByRole('button', { name: 'Your move' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(mine).toBeVisible();
  await page.getByRole('button', { name: 'Done. What does the Shadow do?' }).click();
  await expect(page.getByTestId('rival-move')).toBeVisible();
  await expect(page.getByTestId('rival-move')).not.toContainText('Draw 1 Strategy card.');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(mine).toBeVisible();
  await page.getByRole('button', { name: 'The Shadow’s move' }).click();
  const title = await body(page).locator('h1').innerText();
  await page.reload();
  await go(page);
  await expect(body(page).locator('h1')).toHaveText(title);
  await go(page);
  await expect(page.getByTestId('rival-move').getByRole('heading', { name: title })).toHaveCount(0);
});

test('moves an army by tapping the map', async ({ page }) => {
  await go(page);
  await toMyTurn(page, ['Muster/Army', 'Muster', 'Muster', 'Event']);
  await useDie(page, 'Muster/Army');
  await page.getByRole('button', { name: 'Move armies' }).click();
  await page.waitForTimeout(500);
  // Where it can start from: striped lines, and the rest of the map darker.
  await expect(page.locator('.lit-line.choose path')).toHaveCount(2);
  await expect(page.locator('.veil')).toHaveCount(1);
  await tap(page, 'edoras');
  await expect(page.locator('.lit-line.picked path')).toHaveCount(2);
  await tap(page, 'folde');
  await page.getByRole('button', { name: 'One less Rohan Regular' }).click();
  await page.getByRole('button', { name: 'Move a second army too' }).click();
  await tap(page, 'minas_tirith');
  await tap(page, 'lossarnach');
  await expect(page.locator('.arrow-line')).toHaveCount(2);
  await page.getByRole('button', { name: 'Move both armies' }).click();
  await expect(page.locator('[data-piece=folde] .army')).toHaveCount(1);
  await expect(page.locator('[data-piece=minas_tirith] .army')).toHaveCount(0);
});

test('storms a Stronghold under siege with a button, not a second tap on the same place', async ({ page }) => {
  await go(page);
  await toMyTurn(page, ['Muster/Army', 'Muster', 'Muster', 'Event']);
  // Put the Elves round Moria, with two Orcs inside.
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('wotr.game.v1')!), turn = save.turns[save.turns.length - 1], g = turn.start, n = g.siege.length, moria = 27;
    g.siege[moria] = 1; g.reg[6 * n + moria] = 2; g.reg[n + moria] = 1; g.eli[n + moria] = 2; g.ldr[n + moria] = 1; g.pol[1] = 3; g.act[1] = 1;
    turn.log = []; turn.shown = []; localStorage.setItem('wotr.game.v1', JSON.stringify(save));
  });
  await page.reload();
  await toMyTurn(page, ['Muster/Army', 'Muster', 'Muster', 'Event']);
  // The siege is always in view, and a tap explains it.
  await expect(page.getByTestId('siege')).toContainText('Your 3 around their 2');
  await page.getByTestId('siege').click();
  const sheet = page.getByRole('dialog', { name: 'Siege of Moria' });
  await expect(sheet).toContainText('You hit only on a 6');
  await expect(sheet).toContainText('You have 2 Elites there.');
  await sheet.getByRole('button', { name: 'Close' }).click();
  await useDie(page, 'Muster/Army');
  await page.getByRole('button', { name: 'Attack', exact: true }).click();
  await expect(body(page)).toContainText('To storm a Stronghold you besiege, tap your army around it.');
  await tap(page, 'moria');
  await page.getByRole('button', { name: 'Storm the Stronghold' }).click();
  await expect(body(page)).toContainText('Moria: storming the Stronghold.');
  await expect(page.locator('.arrow-line')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fight', exact: true }).click();
  await expect(page.getByTestId('your-turn')).toHaveCount(0);
});

test('plays a real card the app knew nothing about', async ({ page }) => {
  await go(page);
  await toMyTurn(page);
  await useDie(page, 'Event');
  await page.getByRole('button', { name: 'Play an Event card' }).click();
  await page.getByRole('searchbox').fill('eomer');
  await page.getByRole('button', { name: /Éomer, Son of Éomund/ }).click();
  await page.getByRole('button', { name: 'Play this card' }).click();
  await expect(body(page).locator('h1')).toHaveText('Choose a region');
  await tap(page, 'edoras');
  await go(page);
  await page.getByRole('button', { name: /An Elite in Edoras/ }).click();
  // The Shadow may already have moved, but Edoras keeps its new Elite and Leader.
  await expect(page.locator('[data-piece=edoras] .army')).toHaveCount(1);
});

test('plays several turns to the end of the list without a hitch', async ({ page }) => {
  test.setTimeout(60_000);
  await go(page);
  for (let i = 0; i < 60; i++) {
    const id = await body(page).getAttribute('data-testid');
    if (id === 'over') break;
    if (id === 'your-turn') {
      if (!(await page.locator('.kinds button').count())) await page.locator('.dice-row-pick button').first().click();
      const move = page.getByRole('button', { name: /^(Move|Hide) the Fellowship/ });
      await (await move.count() ? move.first() : page.getByRole('button', { name: 'Set the die aside' })).click();
      await go(page);
    } else if (id === 'roll') await page.getByRole('button', { name: 'Roll for me' }).click();
    else if (id === 'rival-move' || id === 'my-move') await go(page);
    else await answer(page);
  }
  await expect(body(page)).toBeVisible();
});

test('cards let you choose exactly who goes: three Companions together, then part of an army', async ({ page }) => {
  const playCard = async (name: RegExp, search: string) => {
    await toMyTurn(page, ['Event', 'Event', 'Muster', 'Muster']);
    await useDie(page, 'Event');
    await page.getByRole('button', { name: 'Play an Event card' }).click();
    await page.getByRole('searchbox').fill(search);
    await page.getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Play this card' }).click();
  };
  await go(page);
  await playCard(/Gwaihir the Windlord/, 'gwaihir');
  await expect(body(page).locator('h1')).toHaveText('Which Companions go?');
  for (const who of ['Legolas', 'Gimli', 'Boromir']) await page.getByRole('button', { name: new RegExp(`^${who}`) }).click();
  await tap(page, 'bree');
  await page.getByRole('button', { name: 'Go to Bree' }).click();
  await expect(page.locator('[data-piece=bree] .person')).toHaveCount(3);
  await playCard(/Through a Day and a Night/, 'through a day');
  await expect(body(page).locator('h1')).toHaveText('Which army?');
  await tap(page, 'bree');
  await tap(page, 'north_downs');
  await page.getByRole('button', { name: 'Boromir', exact: true }).click();
  await page.getByRole('button', { name: 'Go to North Downs' }).click();
  await expect(page.locator('[data-piece=north_downs] .person')).toHaveCount(2);
  await expect(page.locator('[data-piece=bree] .person')).toHaveCount(1);
});

test('going back from the long list of cards starts on a fresh, unscrolled panel', async ({ page }) => {
  await go(page);
  await toMyTurn(page);
  await useDie(page, 'Event');
  await page.getByRole('button', { name: 'Play an Event card' }).click();
  const cards = (await body(page).elementHandle())!;
  expect(await cards.evaluate((b) => { b.scrollTo(0, 9999); return b.scrollTop; })).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  // Safari may keep an old scroll position, so the scrolled box itself has to be gone.
  expect(await cards.evaluate((b) => b.isConnected)).toBe(false);
  expect(await body(page).evaluate((b) => b.scrollTop)).toBe(0);
  await expect(body(page).locator('> *').first()).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Play an Event card' })).toBeVisible();
});

test('asks which cards you drew, remembers them, and says why one cannot be played', async ({ page }) => {
  await go(page);
  const ask = page.getByTestId('ask-cards');
  await expect(ask).toContainText('Which 2 cards do you hold?');
  await ask.getByRole('button', { name: 'Choose the cards' }).click();
  await page.getByRole('searchbox').fill('dunharrow');
  await page.getByRole('button', { name: /Dead Men of Dunharrow/ }).click();
  // Straight on to the other deck.
  await expect(page.getByRole('dialog', { name: 'Which Strategy card?' })).toBeVisible();
  await page.getByRole('searchbox').fill('elrond');
  await page.getByRole('button', { name: /Wisdom of Elrond/ }).click();
  const sheet = page.getByRole('dialog', { name: 'My cards' });
  await expect(sheet.getByText('Not now. Strider or Aragorn must be in Rohan.')).toBeVisible();
  await expect(sheet.getByText('Ready to play on your turn.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(ask).toHaveCount(0);
  await page.reload();
  await toMyTurn(page);
  await page.getByRole('button', { name: 'My cards (2)' }).click();
  await expect(sheet.getByText('You can play it now with')).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await useDie(page, 'Event');
  await page.getByRole('button', { name: 'Play an Event card' }).click();
  await expect(page.locator('.no-go li')).toHaveText(/Dead Men of Dunharrow.*Strider or Aragorn must be in Rohan/);
  await expect(page.locator('.cards button')).toHaveCount(1);
  await page.getByRole('button', { name: /Wisdom of Elrond/ }).click();
  await page.getByRole('button', { name: 'Play this card' }).click();
  await expect(body(page).locator('h1')).not.toHaveText('Play an Event card');
  // A card told wrongly can be taken back.
  await page.getByRole('button', { name: /^My cards/ }).click();
  await sheet.getByRole('button', { name: 'Remove Dead Men of Dunharrow' }).click();
  await expect(sheet.locator('.my-cards li')).toHaveCount(0);
  // And a count that differs from the real hand can be put right.
  const count = sheet.getByRole('heading', { name: /Character: 1 card/ });
  await expect(count).toBeVisible();
  const more = sheet.getByRole('button', { name: 'I hold one Character card more' });
  if (await more.isEnabled()) { await more.click(); await expect(sheet.getByRole('heading', { name: /Character: 2 cards/ })).toBeVisible(); }
});

test('the question about cards can be skipped, or switched off', async ({ page }) => {
  await go(page);
  const ask = page.getByTestId('ask-cards');
  const flip = async () => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('switch', { name: /Ask which cards I draw/ }).click();
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Close' }).click();
  };
  await expect(ask).toBeVisible();
  await flip();
  await expect(ask).toHaveCount(0);
  await flip();
  await ask.getByRole('button', { name: 'Skip' }).click();
  await expect(ask).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'My cards (2)' })).toBeVisible();
  await expect(ask).toHaveCount(0);
});
