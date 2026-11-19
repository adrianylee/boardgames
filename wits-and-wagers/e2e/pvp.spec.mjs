import { expect, test } from '@playwright/test';
import { SEEDED_URL } from '../playwright.config.mjs';
import { RULES, SPEED, moveWorker } from '../src/game/arena.mjs';

async function enter(page, name, code) {
  await page.goto(code ? '/?room=' + code : '/');
  await page.getByRole('textbox', { name: 'Your name' }).fill(name);
  await page.locator('#entry-submit').click();
  await expect(page.getByRole('heading', { name: /Room [A-Z]{4}/ })).toBeVisible();
  return (await page.locator('.room-code').innerText()).trim();
}

const inspect = (page) => page.evaluate(() => document.querySelector('#arena').inspect());
const me = (page) => page.evaluate(() => document.querySelector('#pvp-scores .me').dataset.player);
const worker = (data, owner) => data.workers.find((candidate) => candidate.owner === owner);
const atHome = (w) => Math.hypot(w.x - w.home.x, w.y - w.home.y) < .2;
const START_TOP = 690;
const GUESSES = ['-1000000000000000', '1000000000000000', '999999999999999'];
const SHOTS = process.env.WITS_SHOTS;

/** Saves a screenshot when WITS_SHOTS names a folder, so a run can hand its evidence to a reviewer. */
async function snap(target, name) {
  if (SHOTS) await target.screenshot({ path: `${SHOTS}/${name}.png` });
}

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

async function openPages(browser, viewports) {
  const pages = [];
  const errors = [];
  for (const viewport of viewports) {
    const context = await browser.newContext({ reducedMotion: 'no-preference', viewport });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    pages.push(page);
  }
  return { pages, errors };
}

async function nextRound(pages) {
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
}

async function waitFor(page, check, timeout = 10_000, message) {
  let data;
  await expect.poll(async () => Boolean(check(data = await inspect(page))), { timeout, message }).toBe(true);
  return data;
}

/** Bays drawn this round: every player in a different, valid bay with its one worker at home in the middle of it. */
function bayDraw(data, players) {
  const bays = players.map((id) => data.bays[id]);
  expect(new Set(bays).size, 'no two players share a bay').toBe(players.length);
  for (const bay of bays) expect(Number.isInteger(bay) && bay >= 0 && bay < players.length).toBe(true);
  expect(data.workers, 'one worker per player').toHaveLength(players.length);
  const width = (1600 - 40) / players.length;
  for (const id of players) expect(worker(data, id).home.x).toBeCloseTo(20 + (data.bays[id] + .5) * width, 5);
  return bays;
}

/** Holds a key until the player's worker passes a check, then lets go. */
async function hold(page, key, owner, check, timeout, message) {
  await page.keyboard.down(key);
  try {
    return await waitFor(page, (data) => check(worker(data, owner)), timeout, message);
  } finally {
    await page.keyboard.up(key);
  }
}

/** Walks the worker along the start row with A or D until it stands within `near` units of x. */
async function walkTo(page, owner, x, near) {
  const from = worker(await inspect(page), owner).x;
  if (Math.abs(from - x) <= near) return;
  await hold(page, from < x ? 'd' : 'a', owner, (w) => Math.abs(w.x - x) <= near, 25_000, 'walks to x ' + Math.round(x));
}

test('a PVP round shows the controls while players plan, announces FIGHT, then WASD walks, left click punches and right click pings', async ({ browser }) => {
  test.setTimeout(240_000);
  const { pages, errors } = await openPages(browser, [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }]);
  const [a, b, c] = pages;
  try {
    const code = await enter(a, 'Aria');
    await enter(b, 'Bex', code);
    await enter(c, 'Cy', code);
    await expect(a.getByLabel('Bet seconds')).toHaveValue('20');

    // The PVP checkbox row is the same control, label and row size as the auto-rounds row above it.
    const rows = await a.evaluate(() => ['autoRounds', 'pvp'].map((name) => {
      const input = document.querySelector(`#settings input[name="${name}"]`);
      const box = (node) => { const { width, height } = node.getBoundingClientRect(); return { width, height }; };
      const style = getComputedStyle(input.closest('label'));
      return { input: box(input), label: box(input.closest('label')), font: style.fontSize, weight: style.fontWeight, lineHeight: style.lineHeight };
    }));
    expect(rows[1]).toEqual(rows[0]);
    await snap(a.locator('#settings fieldset').first(), 'lobby-checkboxes');

    await a.getByLabel(/PVP/).check();
    await expect(a.getByLabel('Bet seconds')).toHaveValue('30');
    await a.getByLabel('Guess seconds').fill('15');
    await expect(b.locator('#pvp-note')).toContainText('WASD moves, left click punches, and right click pings a target');
    await a.getByRole('button', { name: 'Start game' }).click();
    await a.locator('.choices button').first().click();
    await submitGuesses(pages);
    for (const page of pages) {
      await expect(page.locator('#arena')).toBeVisible({ timeout: 20_000 });
      expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
      const arena = await page.locator('#arena').boundingBox();
      expect(arena.y + arena.height).toBeLessThanOrEqual(page.viewportSize().height);
    }

    // Planning: the banner and the controls card show, workers hold in their bays, and only pings go through.
    const [aria, bex] = [await me(a), await me(b)];
    const players = [aria, bex, await me(c)];
    const opening = await inspect(a);
    expect(opening.loading).toBe(true);
    expect(opening.liveAt - opening.t, 'about 5 s of loading left when the arena opens').toBeGreaterThan(RULES.loadMs - 1_500);
    const firstBays = bayDraw(opening, players);
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', 'load');
    await expect(a.locator('#go-banner')).toContainText(/Load your chips/i);
    await expect(a.locator('#go-banner')).toContainText('Stay in your bay');
    await expect(a.locator('.go-controls')).toBeVisible();
    await expect(a.locator('.go-controls h2')).toHaveText('Controls');
    await expect(a.locator('.go-controls .ctl kbd:visible')).toHaveText(['W', 'A', 'S', 'D', 'Left click', 'Right click']);
    await expect(a.locator('.go-controls .ctl .how:visible')).toHaveText(['WASD move', 'Left click punch', 'Right click ping a target']);
    await expect(a.locator('.go-legend li')).toHaveCount(3);
    await snap(a.locator('#arena'), 'planning-controls');

    await a.evaluate(() => document.addEventListener('contextmenu', (event) => { window.menuSuppressed = event.defaultPrevented; }));
    const prey = worker(opening, bex);
    await a.keyboard.down('w');
    await clickArena(a, 700, 400, 'left');
    await clickArena(a, prey.x, prey.y, 'right');
    expect(await a.evaluate(() => window.menuSuppressed), 'a right click never opens the browser menu').toBe(true);
    const pinged = await waitFor(c, (data) => data.pings.some((ping) => ping.by === aria), 2_000, 'Cy sees the ping');
    expect(pinged.loading, 'pings work while planning').toBe(true);
    expect(pinged.pings.find((ping) => ping.by === aria).on, 'a ping on a worker names it').toBe(bex + ':1');
    expect(pinged.events.find((event) => event.type === 'ping')).toMatchObject({ by: aria + ':1', on: bex + ':1' });
    await expect(b.locator('#notice')).toContainText('Aria pinged you as a target');
    await clickArena(c, 800, 470, 'right');
    const plain = await waitFor(a, (data) => data.pings.some((ping) => ping.on === null), 2_000, 'Aria sees Cy ping the floor');
    expect(plain.pings.find((ping) => ping.on === null)).toMatchObject({ x: 800, y: 470 });
    await c.waitForTimeout(150);
    await snap(c.locator('#arena'), 'ping-on-target');
    await waitFor(c, (data) => !data.pings.length, 3_000, 'pings fade within a couple of seconds');
    const frozen = await inspect(a);
    expect(frozen.loading, 'still inside the 5 second stage').toBe(true);
    expect(atHome(worker(frozen, aria)), 'held W does not leave the bay').toBe(true);
    expect(worker(frozen, aria).punchReadyAt, 'a left click does not punch while planning').toBeLessThanOrEqual(frozen.t);
    await expect(a.locator('#timer')).toHaveText(/0:(30|2\d)/);
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', /^[123]$/, { timeout: 4_000 });
    await expect(a.locator('#go-number')).toHaveText(/^[123]$/);
    await expect(a.locator('.go-controls')).toBeVisible();

    // FIGHT: the moment workers may leave their bays. The controls card fades, and the call fades within 3 s.
    await a.evaluate(() => {
      const go = document.querySelector('#arena-go');
      new MutationObserver(() => {
        if (go.dataset.step === '' && window.fightGone === undefined) window.fightGone = document.querySelector('#arena').inspect();
      }).observe(go, { attributes: true, attributeFilter: ['data-step'] });
    });
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '0', { timeout: 4_000 });
    await expect(a.locator('#go-number')).toHaveText('FIGHT!');
    const went = await inspect(a);
    expect(went.now - went.liveAt).toBeLessThan(800);
    await expect.poll(() => a.locator('.go-controls').evaluate((node) => Number(getComputedStyle(node).opacity)), { timeout: 1_000 }).toBe(0);
    await snap(a.locator('#arena'), 'fight-call');
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '', { timeout: 3_000 });
    const faded = await a.evaluate(() => window.fightGone);
    expect(faded.now - faded.liveAt, 'FIGHT is gone within 3 s').toBeLessThan(3_000);
    await expect(a.locator('#arena-go')).toBeHidden();

    // The key strip states the controls in the player's colour.
    const strip = a.locator('.arena-keys');
    await expect(strip.locator('.ctl')).toHaveCount(1);
    await expect(strip.locator('.ctl .who')).toHaveText('You');
    await expect(strip.locator('.ctl kbd:visible')).toHaveText(['W', 'A', 'S', 'D', 'Left click', 'Right click']);
    const paint = await a.locator('.pvp').evaluate((node) => {
      const probe = document.createElement('i');
      probe.style.background = 'var(--player)';
      node.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    expect(await strip.locator('.ctl .who').evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(paint);

    // W held through the countdown walks at FIGHT. Then Aria walks back down and along the row to Bex and punches.
    await expect.poll(async () => worker(await inspect(a), aria).y, { timeout: 5_000 }).toBeLessThan(700);
    await a.keyboard.up('w');
    await hold(a, 's', aria, (w) => w.y > 718, 5_000, 'back in the start row');
    await walkTo(a, aria, prey.x, 30);
    const close = worker(await inspect(a), bex);
    await clickArena(a, close.x, close.y, 'left');
    await expect.poll(async () => {
      const data = await inspect(b);
      return worker(data, bex).stunUntil > data.now;
    }, { timeout: 3_000 }).toBe(true);
    await expect(b.locator('#notice')).toContainText('You were hit');

    await expect(a.locator('#pvp-reveal')).toBeVisible({ timeout: 40_000 });
    await expect(a.locator('#ready')).toBeEnabled({ timeout: 15_000 });
    expect((await inspect(c)).live).toBe(false);
    await expect.poll(async () => (await inspect(c)).workers.every(({ drawn, home }) =>
      Math.abs(drawn.x - home.x) + Math.abs(drawn.y - home.y) < 1), { timeout: 8_000 }).toBe(true);

    // Round two: Aria's guess won, so she has cash to load while planning, and every player draws a new bay.
    await nextRound(pages);
    await expect(a.locator('#arena')).toBeVisible({ timeout: 25_000 });
    const secondBays = bayDraw(await inspect(a), players);
    console.log('bays by round', JSON.stringify({ round1: firstBays, round2: secondBays }));
    await expect(a.locator('.load')).toHaveCount(1);
    const rack = a.locator('.load input');
    const rackBox = await rack.boundingBox();
    await a.mouse.move(rackBox.x + 4, rackBox.y + rackBox.height / 2);
    await a.mouse.down();
    await a.mouse.move(rackBox.x + rackBox.width * .4, rackBox.y + rackBox.height / 2, { steps: 5 });
    await a.mouse.up();
    await expect.poll(async () => BigInt(worker(await inspect(a), aria).chips), { timeout: 2_500 }).toBeGreaterThan(0n);
    const loaded = await inspect(a);
    expect(loaded.t, 'the load was accepted during the loading stage').toBeLessThan(loaded.liveAt);
    expect(worker(loaded, aria).punchReadyAt, 'dragging the slider does not punch').toBeLessThanOrEqual(loaded.t);
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '', { timeout: 8_000 });

    // Live: a left click on the slider never punches, while the same click on the floor does.
    await a.mouse.click(rackBox.x + rackBox.width * .5, rackBox.y + rackBox.height / 2);
    await a.waitForTimeout(400);
    const afterSlider = await inspect(a);
    expect(worker(afterSlider, aria).punchReadyAt).toBeLessThanOrEqual(afterSlider.t);
    await clickArena(a, 800, 450, 'left');
    await expect.poll(async () => {
      const data = await inspect(a);
      return worker(data, aria).punchReadyAt > data.t;
    }, { timeout: 2_000 }).toBe(true);

    // The slider shows only while the worker is in the start row, and returns when the worker walks back.
    const slider = a.locator('.load');
    await expect(slider).toBeVisible();
    await hold(a, 'w', aria, (w) => w.drawn.y < START_TOP - 20, 5_000);
    await expect(slider).toBeHidden();
    await expect(a.locator('.load', { hasText: /locked/i })).toHaveCount(0);
    await hold(a, 's', aria, (w) => w.drawn.y > START_TOP + 10, 6_000);
    await expect(slider).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(pages.map((page) => page.context().close()));
  }
});

test.describe('with power-ups laid out per worker', () => {
  test.use({ baseURL: SEEDED_URL });

  // Seeds (playwright.config): above every worker a red fist at 70, a freeze gun at 150 and a bolt at 230.
  test('the bolt triples speed, the freeze gun fires at the cursor, and a frozen worker drops a chip on every hit', async ({ browser }) => {
    test.setTimeout(420_000);
    const { pages, errors } = await openPages(browser, Array(3).fill({ width: 1440, height: 900 }));
    const [a, b, c] = pages;
    const byOwner = new Map();
    try {
      const code = await enter(a, 'Aria');
      await enter(b, 'Bex', code);
      await enter(c, 'Cy', code);
      await a.getByLabel(/PVP/).check();
      await a.getByLabel('Rounds', { exact: true }).fill('2');
      await a.getByLabel('Guess seconds').fill('15');
      await a.getByLabel('Bet seconds').fill('60');
      await a.getByRole('button', { name: 'Start game' }).click();
      await a.locator('.choices button').first().click();
      await submitGuesses(pages);
      for (const page of pages) await expect(page.locator('#arena')).toBeVisible({ timeout: 20_000 });
      const ids = await Promise.all(pages.map(me));
      const [aria] = ids;
      ids.forEach((id, i) => byOwner.set(id, pages[i]));
      const opening = await inspect(a);
      const firstBays = bayDraw(opening, ids);
      expect(opening.powerups.map(({ kind }) => kind).sort()).toEqual(['boost', 'freeze', 'stun'].flatMap((kind) => [kind, kind, kind]).sort());
      await snap(a.locator('#arena'), 'round1-bays');
      const home = (owner) => worker(opening, owner).home;
      await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '0', { timeout: 8_000 });

      // Round 1, at FIGHT: Aria walks straight up through her red fist, freeze gun and bolt.
      await a.keyboard.down('w');
      const armed = await waitFor(a, (data) => worker(data, aria).stunCharges === 3 && worker(data, aria).freezeShots === 1, 8_000);
      expect(armed.powerups.filter((item) => item.x === home(aria).x && item.y > home(aria).y - 200), 'the fist and gun in her column were taken').toEqual([]);
      await expect(a.locator('.arena-keys .ctl .power')).toHaveText('Stun fists ×3Freeze gun');
      await expect(a.locator('.arena-keys .ctl .how:visible')).toHaveText(['WASD move', 'Left click freeze shot at cursor', 'Right click ping a target']);
      await snap(a.locator('#arena'), 'blue-fists');

      // The bolt: measure the worker's speed from the server's own positions while the sprint runs.
      const sprinting = await waitFor(a, (data) => worker(data, aria).boostUntil > data.t + 2_000, 12_000, 'Aria picks up the bolt');
      expect(worker(sprinting, aria).freezeShots, 'the gun below the bolt came first').toBe(1);
      const samples = [];
      for (let i = 0; i < 12; i += 1) {
        const data = await inspect(a);
        const runner = worker(data, aria);
        if (runner.boostUntil > data.t && !samples.some((sample) => sample.t === data.t)) samples.push({ t: data.t, y: runner.y });
        await a.waitForTimeout(120);
      }
      const [from, to] = [samples[0], samples.at(-1)];
      // Each band adds its own speed to the sprint's +200% of base, so the shared step says where a boosted walk ends.
      const predicted = { x: 0, y: from.y, dir: { x: 0, y: -1 }, target: null, boostUntil: Infinity, stunUntil: 0 };
      moveWorker(predicted, to.t - from.t, 0);
      const ratio = (from.y - to.y) / (from.y - predicted.y);
      console.log('boosted speed', JSON.stringify({ samples: samples.length, seconds: (to.t - from.t) / 1_000, from: from.y, to: to.y,
        timesBase: (from.y - to.y) / ((to.t - from.t) / 1_000) / SPEED, ratio }));
      expect(to.t - from.t).toBeGreaterThan(800);
      expect(ratio).toBeGreaterThan(.97);
      expect(ratio).toBeLessThan(1.03);
      await waitFor(a, (data) => worker(data, aria).boostUntil <= data.t || worker(data, aria).y < 120, 4_000);
      await a.keyboard.up('w');

      // The gun fires at the clicked point: Aria aims at the rival idle in the next bay, inside the gun's range.
      const bex = ids.slice(1).find((id) => Math.abs(opening.bays[id] - opening.bays[aria]) === 1);
      const target = home(bex);
      await clickArena(a, target.x, target.y, 'left');
      const flying = await waitFor(a, (data) => data.shots.length > 0, 1_000, 'a shot is in flight');
      await snap(a.locator('#arena'), 'projectile');
      expect(worker(flying, aria).freezeShots).toBe(0);
      expect(worker(flying, aria).stunCharges, 'a freeze shot does not spend a stun charge').toBe(3);
      const iced = await waitFor(a, (data) => data.events.some((event) => event.type === 'shot' && event.by === aria + ':1'), 4_000);
      const shot = iced.events.find((event) => event.type === 'shot' && event.by === aria + ':1');
      expect(shot).toMatchObject({ on: bex + ':1', outcome: 'freeze' });
      const victim = worker(iced, bex);
      expect(victim.frozenUntil - iced.t).toBeGreaterThan(RULES.freezeMs - 600);
      expect(victim.stunUntil, 'frozen counts as stunned').toBeGreaterThanOrEqual(victim.frozenUntil);
      await expect(byOwner.get(bex).locator('#notice')).toContainText('You are frozen');
      await a.waitForTimeout(300);
      await snap(a.locator('#arena'), 'frozen-worker');
      await waitFor(byOwner.get(bex), (data) => worker(data, bex).frozenUntil <= data.t, 4_000, 'the freeze lasts 3 s');

      // Round 2: Aria won round 1, so she loads $200 and waits in her bay. The rival in the next bay walks up for the
      // fist and gun, comes back down the row, freezes her point blank and smashes her while she is frozen.
      await expect(a.locator('#ready')).toBeEnabled({ timeout: 70_000 });
      await nextRound(pages);
      await expect(a.locator('#arena')).toBeVisible({ timeout: 25_000 });
      const reopened = await inspect(a);
      const secondBays = bayDraw(reopened, ids);
      console.log('bays by round', JSON.stringify({ round1: firstBays, round2: secondBays }));
      await expect(a.locator('#go-banner')).toBeVisible();
      const ariaBay = reopened.bays[aria];
      const rival = ids.slice(1).find((id) => Math.abs(reopened.bays[id] - ariaBay) === 1);
      await a.locator('.load input').fill('2');
      await expect.poll(async () => worker(await inspect(a), aria).chips, { timeout: 2_500 }).toBe(200);
      expect((await inspect(a)).loading, 'the load landed inside the loading stage').toBe(true);
      await snap(a, 'loading-banner');
      await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '0', { timeout: 8_000 });
      await snap(a.locator('#arena'), 'round2-bays');

      const page = byOwner.get(rival);
      const spot = worker(reopened, aria).home;
      await hold(page, 'w', rival, (w) => w.freezeShots === 1 && w.stunCharges === 3, 8_000, 'the rival takes the fist and the gun');
      await hold(page, 's', rival, (w) => w.y > 718, 8_000, 'back in the start row');
      await walkTo(page, rival, spot.x + Math.sign(reopened.bays[rival] - ariaBay) * 45, 6);
      await page.waitForTimeout(250);
      await snap(page.locator('#arena'), 'closing-in');

      await clickArena(page, spot.x, spot.y, 'left');
      const frozenPrey = await waitFor(page, (data) => worker(data, aria).frozenUntil > data.t, 3_000, 'Aria frozen point blank');
      expect(frozenPrey.events.find((event) => event.type === 'shot' && event.by === rival + ':1')).toMatchObject({ on: aria + ':1', outcome: 'freeze' });
      await snap(a.locator('#arena'), 'frozen-loaded-worker');
      const chipsFrozen = BigInt(worker(frozenPrey, aria).chips);
      await page.waitForTimeout(RULES.punchCooldownMs + 50);
      await clickArena(page, spot.x, spot.y, 'left');
      const smashed = await waitFor(page, (data) => data.events.some((event) => event.outcome === 'smash'), 2_000);
      expect(smashed.events.find((event) => event.outcome === 'smash')).toMatchObject({ type: 'punch', by: rival + ':1', on: aria + ':1' });
      const smashDrop = await waitFor(page, (data) => BigInt(worker(data, aria).chips) < chipsFrozen, 2_000, 'a hit on a frozen worker drops a chip');
      expect(smashDrop.events.some((event) => event.type === 'drop' && event.by === aria + ':1')).toBe(true);
      expect(worker(smashDrop, rival).stunCharges, 'the punch spent a stun charge').toBe(2);
      await expect(a.locator('#notice')).toContainText(/smashed|dropped/);
      await snap(page.locator('#arena'), 'frozen-smash-drop');
      await waitFor(a, (data) => worker(data, aria).frozenUntil <= data.t, 4_000);

      expect(errors).toEqual([]);
    } finally {
      await Promise.all(pages.map((one) => one.context().close()));
    }
  });
});
