import { expect, test } from '@playwright/test';

async function enter(page, name, code) {
  await page.goto(code ? '/?room=' + code : '/');
  await page.getByRole('textbox', { name: 'Your name' }).fill(name);
  await page.locator('#entry-submit').click();
  await expect(page.getByRole('heading', { name: /Room [A-Z]{4}/ })).toBeVisible();
  return (await page.locator('.room-code').innerText()).trim();
}

const inspect = (page) => page.evaluate(() => document.querySelector('#arena').inspect());
const me = (page) => page.evaluate(() => document.querySelector('#pvp-scores .me').dataset.player);
const worker = (data, owner, slot) => data.workers.find((candidate) => candidate.owner === owner && candidate.slot === slot);
const atHome = (w) => Math.hypot(w.x - w.home.x, w.y - w.home.y) < .2;
const START_TOP = 690;
const GUESSES = ['-1000000000000000', '1000000000000000', '999999999999999'];

async function clickArena(page, x, y, button = 'left') {
  const box = await page.locator('#arena').boundingBox();
  await page.mouse.click(box.x + x / 1600 * box.width, box.y + y / 800 * box.height, { button });
}

async function submitGuesses(pages) {
  for (const [i, page] of pages.entries()) {
    await page.getByRole('textbox', { name: /Your estimate/ }).fill(GUESSES[i]);
    await page.getByRole('button', { name: 'Submit guess' }).click();
  }
}

test('a PVP round counts down while workers load, then right click moves, left click punches and sliders follow the start row', async ({ browser }) => {
  test.setTimeout(240_000);
  const pages = [];
  const errors = [];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }]) {
    const context = await browser.newContext({ reducedMotion: 'no-preference', viewport });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    pages.push(page);
  }
  const [a, b, c] = pages;
  try {
    const code = await enter(a, 'Aria');
    await enter(b, 'Bex', code);
    await enter(c, 'Cy', code);
    await expect(a.getByLabel('Bet seconds')).toHaveValue('20');
    await expect(a.getByLabel(/PVP/)).toHaveAccessibleName(/Worker 2: right click move, left click punch/);
    await a.getByLabel(/PVP/).check();
    await expect(a.getByLabel('Bet seconds')).toHaveValue('30');
    await a.getByLabel('Guess seconds').fill('15');
    await expect(b.locator('#pvp-note')).toContainText('right click moves and left click punches');
    await a.getByRole('button', { name: 'Start game' }).click();
    await a.locator('.choices button').first().click();
    await submitGuesses(pages);
    for (const page of pages) {
      await expect(page.locator('#arena')).toBeVisible({ timeout: 20_000 });
      expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
      const arena = await page.locator('#arena').boundingBox();
      expect(arena.y + arena.height).toBeLessThanOrEqual(page.viewportSize().height);
    }

    // The loading stage: a countdown and a Controls card, with every worker held in its bay.
    const [aria, bex] = [await me(a), await me(b)];
    expect((await inspect(a)).loading).toBe(true);
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', /^[123]$/);
    await expect(a.locator('#go-number')).toHaveText(/^[123]$/);
    await expect(a.locator('.go-controls h2')).toHaveText('Controls');
    await a.keyboard.down('w');
    await clickArena(a, 540, 610, 'right');
    await clickArena(a, 700, 400, 'left');
    await a.waitForTimeout(500);
    const frozen = await inspect(a);
    expect(frozen.loading, 'still inside the 3 second stage').toBe(true);
    const mine = frozen.workers.filter((candidate) => candidate.owner === aria);
    expect(mine.map(atHome)).toEqual([true, true]);
    expect(mine.map((candidate) => candidate.punchReadyAt <= frozen.t)).toEqual([true, true]);
    await expect(a.locator('#timer')).toHaveText(/0:(30|2\d)/);
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '0', { timeout: 4_000 });
    await expect(a.locator('#go-number')).toHaveText('GO!');

    // The key strip states the mapping per worker, in the player's colour.
    const strip = a.locator('.arena-keys');
    await expect(strip.locator('.ctl[data-worker="1"] .who')).toHaveText('Worker 1');
    await expect(strip.locator('.ctl[data-worker="2"] .who')).toHaveText('Worker 2');
    await expect(strip.locator('.ctl[data-worker="1"] kbd')).toHaveText(['W', 'A', 'S', 'D', 'Space']);
    await expect(strip.locator('.ctl[data-worker="2"] kbd:visible')).toHaveText(['Right click', 'Left click']);
    await expect(strip.locator('.ctl[data-worker="2"]')).toContainText('Right click move');
    await expect(strip.locator('.ctl[data-worker="2"]')).toContainText('Left click punch');
    const paint = await a.locator('.pvp').evaluate((node) => {
      const probe = document.createElement('i');
      probe.style.background = 'var(--player)';
      node.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    expect(await strip.locator('.ctl .who').first().evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(paint);

    // A key held through the countdown walks worker 1 at GO. The ignored right click left worker 2 where it was.
    await expect.poll(async () => worker(await inspect(a), aria, 1).y, { timeout: 5_000 }).toBeLessThan(700);
    await a.keyboard.up('w');
    expect(atHome(worker(await inspect(a), aria, 2))).toBe(true);

    await clickArena(a, 540, 610, 'right');
    await clickArena(b, 580, 610, 'right');
    await expect.poll(async () => {
      const data = await inspect(b);
      return [worker(data, aria, 2), worker(data, bex, 2)].map(({ x, y }) => [x, y]);
    }, { timeout: 15_000 }).toEqual([[540, 610], [580, 610]]);

    await a.evaluate(() => document.addEventListener('contextmenu', (event) => { window.menuSuppressed = event.defaultPrevented; }));
    await clickArena(a, 560, 610, 'right');
    expect(await a.evaluate(() => window.menuSuppressed)).toBe(true);
    const moved = await inspect(b);
    expect(worker(moved, bex, 2).stunUntil, 'a right click does not punch').toBeLessThanOrEqual(moved.now);
    await clickArena(a, 900, 400, 'left');
    await expect.poll(async () => {
      const data = await inspect(b);
      return worker(data, bex, 2).stunUntil > data.now;
    }, { timeout: 3_000 }).toBe(true);
    await expect(b.locator('#notice')).toContainText('Worker 2 was hit');

    await expect(a.locator('#pvp-reveal')).toBeVisible({ timeout: 40_000 });
    await expect(a.locator('#ready')).toBeEnabled({ timeout: 15_000 });
    expect((await inspect(c)).live).toBe(false);
    await expect.poll(async () => (await inspect(c)).workers.every(({ drawn, home }) =>
      Math.abs(drawn.x - home.x) + Math.abs(drawn.y - home.y) < 1), { timeout: 8_000 }).toBe(true);

    // Round two: Aria's guess won, so she has cash to load during the countdown.
    for (const page of pages) await page.locator('#ready').click();
    await expect.poll(async () => {
      for (const page of pages) {
        if (await page.locator('.choices button').count()) {
          await page.locator('.choices button').first().click();
          return true;
        }
      }
      return false;
    }, { timeout: 15_000 }).toBe(true);
    await submitGuesses(pages);
    await expect(a.locator('#arena')).toBeVisible({ timeout: 25_000 });
    const rack = a.locator('.load[data-slot="1"] input');
    const rackBox = await rack.boundingBox();
    await a.mouse.move(rackBox.x + 4, rackBox.y + rackBox.height / 2);
    await a.mouse.down();
    await a.mouse.move(rackBox.x + rackBox.width * .4, rackBox.y + rackBox.height / 2, { steps: 5 });
    await a.mouse.up();
    await expect.poll(async () => BigInt(worker(await inspect(a), aria, 1).chips), { timeout: 2_500 }).toBeGreaterThan(0n);
    const loaded = await inspect(a);
    expect(loaded.t, 'the load was accepted during the loading stage').toBeLessThan(loaded.liveAt);
    expect(worker(loaded, aria, 1).punchReadyAt, 'dragging a slider does not punch').toBeLessThanOrEqual(loaded.t);
    await expect(a.locator('.load[data-slot="2"]')).toBeVisible();
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '', { timeout: 6_000 });

    // Live: a left click on a slider never punches, while the same click on the floor does.
    const box2 = await a.locator('.load[data-slot="2"] input').boundingBox();
    await a.mouse.click(box2.x + box2.width * .5, box2.y + box2.height / 2);
    await a.waitForTimeout(400);
    const afterSlider = await inspect(a);
    expect(worker(afterSlider, aria, 2).punchReadyAt).toBeLessThanOrEqual(afterSlider.t);
    await clickArena(a, 800, 450, 'left');
    await expect.poll(async () => {
      const data = await inspect(a);
      return worker(data, aria, 2).punchReadyAt > data.t;
    }, { timeout: 2_000 }).toBe(true);

    // A slider shows only while its worker is in the start row, and returns when the worker walks back.
    const first = a.locator('.load[data-slot="1"]');
    await expect(first).toBeVisible();
    await a.keyboard.down('w');
    await expect.poll(async () => worker(await inspect(a), aria, 1).drawn.y, { timeout: 5_000 }).toBeLessThan(START_TOP - 20);
    await a.keyboard.up('w');
    await expect(first).toBeHidden();
    await expect(a.locator('.load[data-slot="2"]')).toBeVisible();
    await expect(a.locator('.load', { hasText: /locked/i })).toHaveCount(0);
    await a.keyboard.down('s');
    await expect.poll(async () => worker(await inspect(a), aria, 1).drawn.y, { timeout: 6_000 }).toBeGreaterThan(START_TOP + 10);
    await a.keyboard.up('s');
    await expect(first).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(pages.map((page) => page.context().close()));
  }
});
