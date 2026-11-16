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

async function clickArena(page, x, y, button = 'left') {
  const box = await page.locator('#arena').boundingBox();
  await page.mouse.click(box.x + x / 1600 * box.width, box.y + y / 800 * box.height, { button });
}

test('a PVP round fills the screen, moves workers by keys and clicks, lands a punch and marches everyone home', async ({ browser }) => {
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
    await a.getByLabel(/PVP/).check();
    await expect(a.getByLabel('Bet seconds')).toHaveValue('30');
    await a.getByLabel('Guess seconds').fill('15');
    await a.getByRole('button', { name: 'Start game' }).click();
    await expect(b.locator('#pvp-note')).toBeVisible();
    await a.locator('.choices button').first().click();
    for (const [i, page] of pages.entries()) {
      await page.getByRole('textbox', { name: /Your estimate/ }).fill(String(10 ** (i + 1)));
      await page.getByRole('button', { name: 'Submit guess' }).click();
    }
    for (const page of pages) {
      await expect(page.locator('#arena')).toBeVisible({ timeout: 20_000 });
      expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
      const arena = await page.locator('#arena').boundingBox();
      expect(arena.y + arena.height).toBeLessThanOrEqual(page.viewportSize().height);
    }
    await expect(a.locator('#timer')).toHaveText(/0:(30|2\d)/);
    await expect(a.locator('.pvp-mat')).toHaveCount(4);
    await expect(a.locator('.load input')).toHaveCount(2);
    const [aria, bex] = [await me(a), await me(b)];
    const opening = await inspect(a);
    expect(opening.workers.map(({ owner, slot, y }) => [owner === aria, slot, y]).slice(0, 2)).toEqual([[true, 1, 725], [true, 2, 725]]);
    expect(opening.boosts.length).toBeGreaterThanOrEqual(5);
    expect(opening.boosts.length).toBeLessThanOrEqual(9);

    await a.keyboard.down('w');
    await clickArena(a, 540, 610);
    await clickArena(b, 580, 610);
    await expect.poll(async () => worker(await inspect(a), aria, 1).y, { timeout: 5_000 }).toBeLessThan(700);
    await a.keyboard.up('w');
    await expect.poll(async () => {
      const data = await inspect(b);
      return [worker(data, aria, 2), worker(data, bex, 2)].map(({ x, y }) => [x, y]);
    }, { timeout: 15_000 }).toEqual([[540, 610], [580, 610]]);

    await a.evaluate(() => document.addEventListener('contextmenu', (event) => { window.menuSuppressed = event.defaultPrevented; }));
    await clickArena(a, 900, 400, 'right');
    expect(await a.evaluate(() => window.menuSuppressed)).toBe(true);
    await expect.poll(async () => {
      const data = await inspect(b);
      return worker(data, bex, 2).stunUntil > data.now;
    }, { timeout: 3_000 }).toBe(true);
    await expect(b.locator('#notice')).toContainText('Worker 2 was hit');

    await expect(a.locator('#pvp-reveal')).toBeVisible({ timeout: 30_000 });
    await expect(a.locator('#ready')).toBeEnabled({ timeout: 15_000 });
    expect((await inspect(c)).live).toBe(false);
    await expect.poll(async () => (await inspect(c)).workers.every(({ drawn, home }) =>
      Math.abs(drawn.x - home.x) + Math.abs(drawn.y - home.y) < 1), { timeout: 8_000 }).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(pages.map((page) => page.context().close()));
  }
});
