import { expect, test } from '@playwright/test';
import { connectSeat, inspect } from '../scripts/smoke-room.mjs';

async function enter(page, name, color, code) {
  await page.goto(code ? '/?room=' + code : '/');
  await page.getByRole('textbox', { name: 'Your name' }).fill(name);
  await page.locator('#entry-submit').click();
  await expect(page.getByRole('heading', { name: /Room [A-Z]{4}/ })).toBeVisible();
  await page.getByRole('button', { name: color, exact: true }).click();
  await expect(page.getByRole('button', { name: color, exact: true })).toHaveAttribute('aria-pressed', 'true');
  return (await page.locator('.room-code').innerText()).trim();
}

async function guess(page, n, submit = true) {
  await page.getByRole('textbox', { name: /Your estimate/ }).fill(String(n));
  if (submit) {
    await page.getByRole('button', { name: 'Submit guess' }).click();
    await expect(page.locator('#guess-status')).toContainText('Saved:');
  }
}

function place(page, slot, index) {
  return page.locator('[data-slot="' + slot + '"] [data-action="place"][data-chip="' + index + '"]').click();
}

test('two rounds support private doodles, timer submissions, chat, and wager movement', async ({ browser }) => {
  const desktop = await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 1280, height: 800 } });
  const mobile = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const a = await desktop.newPage();
  const b = await mobile.newPage();
  const errors = [];
  for (const page of [a, b]) page.on('pageerror', (error) => errors.push(error.message));
  try {
    const code = await enter(a, 'Aria', 'Coral');
    await expect(a.getByRole('button', { name: 'Start game' })).toBeDisabled();
    await enter(b, 'Bex', 'Teal', code);
    await expect(b.getByRole('button', { name: 'Coral (taken)' })).toBeDisabled();
    await a.getByRole('textbox', { name: 'Chat message' }).fill('Good luck!');
    await a.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(b.getByRole('log')).toContainText('Good luck!');
    await a.getByLabel('Your slogan').fill('Always guessing');
    await a.locator('#slogan-form button').click();
    await expect(a.locator('.roster')).toContainText('Always guessing');
    await expect(a.getByLabel('Rounds', { exact: true })).toHaveValue('4');
    await a.getByLabel('Rounds', { exact: true }).fill('2');
    await a.getByLabel('Question choices').selectOption('4');
    await a.getByLabel('Guess seconds').fill('15');
    await a.getByLabel('Bet seconds').fill('15');
    await a.getByRole('button', { name: 'Save settings' }).click();
    await expect(a.locator('#notice')).toContainText('settings saved');
    await a.getByRole('button', { name: 'Start game' }).click();
    await expect(a.locator('.choices button')).toHaveCount(4);
    if (await a.getByRole('button', { name: 'Switch to light mode' }).count()) await a.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(a.locator('.choices .eyebrow').first()).toHaveCSS('color', 'rgb(23, 68, 50)');
    await a.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(a.locator('.choices .eyebrow').first()).toHaveCSS('color', 'rgb(156, 239, 254)');
    const matHeight = (await a.locator('.answer').first().boundingBox()).height;
    await expect(b.getByRole('heading', { name: 'Waiting for Aria' })).toBeVisible();
    await a.locator('.choices button').first().click();
    await Promise.all([guess(a, 999999999999999), guess(b, 999999999999998, false)]);
    const drawing = await a.locator('#my-plaque svg').boundingBox();
    await expect(a.locator('.guess-plaque .authors')).toHaveCSS('color', 'rgb(42, 36, 28)');
    await a.locator('.guess-plaque .plaque-heading').click();
    await expect(a.locator('#my-plaque path')).toHaveCount(0);
    await a.mouse.move(drawing.x + drawing.width * .94, drawing.y + drawing.height * .25);
    await a.mouse.down();
    await a.mouse.move(drawing.x + drawing.width * .98, drawing.y + drawing.height * .65, { steps: 8 });
    await a.mouse.up();
    await expect(a.locator('#my-plaque path')).toHaveCount(1);
    await expect(b.locator('.plaque-drawing')).toHaveCount(0);
    await expect(a.locator('.phase-bet')).toBeVisible({ timeout: 19_000 });
    await expect(a.locator('.answer')).toHaveCount(4);
    expect((await a.locator('.answer').first().boundingBox()).height).toBe(matHeight);
    await expect(a.locator('.answer-plaque')).toHaveCount(2);
    await expect(a.locator('.table-footer .chip-base-note')).toHaveText('Chip base value $100 each');
    const plaqueLayout = await a.locator('.answer-plaque').first().evaluate((plaque) => {
      const content = plaque.closest('.card-content').getBoundingClientRect();
      const tile = plaque.getBoundingClientRect();
      return { fillsWidth: tile.width === content.width, heightShare: tile.height / content.height };
    });
    expect(plaqueLayout.fillsWidth).toBe(true);
    expect(plaqueLayout.heightShare).toBeCloseTo(.5, 2);
    await expect(a.locator('[data-slot="all-too-high"] .place-buttons button').last()).toHaveCSS('background-color', 'rgb(25, 29, 48)');
    await expect(b.locator('.plaque-drawing path')).toHaveCount(1);
    await expect(a.getByRole('button', { name: 'Lock bets' })).toHaveCount(0);
    await place(a, 'all-too-high', 0);
    await expect(a.getByRole('button', { name: 'Lock bets' })).toHaveCount(0);
    await place(a, 'all-too-high', 1);
    await expect(b.locator('.table-stack')).toHaveCount(2);
    await expect(b.locator('.game')).toHaveClass(/phase-bet/);
    await place(b, 'guess-0', 0);
    await place(b, 'guess-0', 1);
    await expect(a.locator('.round-clock')).toHaveClass(/urgent/, { timeout: 17_000 });
    await expect(a.locator('#sidebar > .round-clock:first-child')).toBeVisible();
    await expect(a.locator('.phase-reveal')).toBeVisible({ timeout: 8_000 });
    await expect(a.locator('#cash-value')).toHaveText('$800');
    await expect(b.locator('.plaque-drawing path')).toHaveCount(1);
    await expect(a.getByRole('link', { name: /^Source/ })).toHaveAttribute('href', /^https:\/\//);
    await a.getByRole('button', { name: 'Ready to continue' }).click();
    await expect(a.locator('#ready')).toHaveText('1/2 Ready');
    await expect(a.locator('#ready')).toBeDisabled();
    await expect(b.locator('#ready')).toHaveText('Ready to continue');
    await a.getByRole('button', { name: 'Nudge' }).click();
    await expect(b.locator('#notice')).toContainText('Aria nudged you');
    await expect(a.locator('.roster-nudge .nudge-counter')).toHaveText('×1');
    await expect(a.locator('.score .profit')).toHaveText('+$800');
    await b.getByRole('button', { name: 'Ready to continue' }).click();
    await expect(b.locator('.choices button')).toHaveCount(4);
    await b.locator('.choices button').last().click();
    await Promise.all([guess(a, 999999999999999), guess(b, 999999999999998)]);
    await expect(a.locator('#my-plaque path')).toHaveCount(0);
    await expect(a.locator('.phase-bet')).toBeVisible({ timeout: 19_000 });
    const slider1 = a.getByRole('slider', { name: 'Chip 1 extra wager' });
    const slider2 = a.getByRole('slider', { name: 'Chip 2 extra wager' });
    await slider1.focus();
    for (let n = 0; n < 4; n++) await slider1.press('ArrowRight');
    await expect(slider1).toHaveValue('400');
    await expect(slider2).toHaveAttribute('aria-valuemax', '400');
    expect((await slider1.boundingBox()).width).toBe((await slider2.boundingBox()).width);
    expect(await slider2.evaluate((el) => el.closest('.wager-control').style.getPropertyValue('--available'))).toBe('50%');
    await place(a, 'all-too-high', 0);
    await expect(a.locator('[data-slot="all-too-high"] ~ .slot-sliders #extra-0')).toHaveValue('400');
    await expect(a.locator('.placed-stacks .table-stack')).toHaveCount(0);
    await expect(b.locator('.table-stack')).toHaveAttribute('title', 'Aria · Chip 1 · $500');
    await slider1.hover();
    await a.mouse.wheel(0, -100);
    await expect(slider1).toHaveValue('500');
    await expect(slider2).toHaveAttribute('aria-valuemax', '300');
    await a.locator('.slot-sliders .base-chip[data-chip="0"]').dragTo(a.locator('[data-slot="guess-0"]'));
    await expect(a.locator('[data-slot="guess-0"] ~ .slot-sliders #extra-0')).toHaveValue('500');
    await expect(b.locator('[data-slot="guess-0"] .table-stack')).toHaveAttribute('title', 'Aria · Chip 1 · $600');
    await place(a, 'all-too-high', 0);
    await place(a, 'guess-0', 1);
    await place(b, 'guess-0', 0);
    await place(b, 'guess-0', 1);
    await expect(a.locator('.phase-finished')).toBeVisible({ timeout: 19_000 });
    await expect(a.locator('.slot-sliders .settled')).toHaveCount(2);
    await expect(a.locator('.chip-base-note')).toHaveCount(0);
    await expect(a.locator('#cash-value')).toHaveText('$3,200');
    await expect(a.locator('.cash-piles .chip-face').first()).toHaveCSS('width', '42px');
    await expect(a.locator('.cash-piles .denom-2500 b').first()).toHaveText('$2500');
    await expect(a.locator('.cash-piles .denom-500 b').first()).toHaveText('$500');
    await expect(a.locator('.cash-piles .denom-100 b').first()).toHaveText('$100');
    await expect(a.locator('.table-stack .chip-face').first()).toHaveCSS('width', '42px');
    await expect(a.getByText('Aria wins!')).toBeVisible();
    await a.getByRole('button', { name: 'Congratulate' }).click();
    await expect(a.locator('.confetti-full i')).toHaveCount(48);
    await b.getByRole('button', { name: 'Congratulate' }).click();
    await expect(a.locator('.congratulate .nudge-counter')).toHaveText('×2');
    await expect(a.locator('.confetti-full canvas')).toHaveCount(1);
    await expect(a.locator('.table-footer').getByRole('button', { name: 'Play again' })).toBeVisible();
    await a.getByRole('button', { name: 'Play again', exact: true }).click();
    await expect(a.locator('#replay')).toHaveText('1/2 Ready');
    await b.getByRole('button', { name: 'Play again', exact: true }).click();
    await expect(a.getByLabel('Rounds', { exact: true })).toHaveValue('2');
    await expect(a.getByLabel('Question choices')).toHaveValue('4');
    expect(errors).toEqual([]);
  } finally {
    await desktop.close();
    await mobile.close();
  }
});

test('a full 20-seat mat shows all tied plaques without a scrollbar', async ({ page, baseURL }) => {
  const code = await enter(page, 'Host', 'Coral');
  const target = new URL(baseURL);
  const peers = await Promise.all(Array.from({ length: 19 }, (_, index) =>
    inspect(target, '/api/rooms/' + code + '/join', { name: 'Player ' + (index + 1) }, 201)));
  const seats = peers.map((peer) => connectSeat(target, peer));
  try {
    await expect(page.locator('.roster [data-player]')).toHaveCount(20);
    await seats[0].state((s) => s.players.every((p) => p.online));
    await page.getByLabel('Guess seconds').fill('15');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.locator('#notice')).toContainText('settings saved');
    await page.getByRole('button', { name: 'Start game' }).click();
    await page.locator('.choices button').first().click();
    await guess(page, 0);
    await Promise.all(seats.map((seat) => seat.act({ type: 'guessDraft', round: 1, value: 0 })));
    await expect(page.locator('.answer-plaque')).toHaveCount(20, { timeout: 19_000 });
    const matRatio = await page.locator('.answer-plaque').first().evaluate((plaque) =>
      plaque.closest('.card-content').getBoundingClientRect().height / plaque.getBoundingClientRect().height);
    expect(matRatio).toBeCloseTo(20, 2);
    await expect(page.locator('.plaque-stack')).toHaveCount(1);
    expect(await page.locator('.plaque-stack').evaluate((stack) => {
      const slot = stack.closest('.card-content').getBoundingClientRect();
      return stack.scrollHeight === stack.clientHeight && stack.lastElementChild.getBoundingClientRect().bottom <= slot.bottom + 1;
    })).toBe(true);
    await expect(page.locator('.mat-column').filter({ has: page.locator('[data-slot="all-too-high"]') }).locator('.odds')).toHaveText('Pays 11:1');
    await expect(page.locator('.answer.empty')).toHaveCount(20);
    expect(await page.locator('.board').evaluate((board) => {
      const bounds = board.getBoundingClientRect();
      return [...board.children].every((card) => {
        const item = card.getBoundingClientRect();
        return item.left >= bounds.left - 1 && item.right <= bounds.right + 1;
      });
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280);
  } finally {
    for (const seat of seats) seat.socket.close();
  }
});
