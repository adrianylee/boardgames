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
const worker = (data, owner, slot) => data.workers.find((candidate) => candidate.owner === owner && candidate.slot === slot);
const atHome = (w) => Math.hypot(w.x - w.home.x, w.y - w.home.y) < .2;
const START_TOP = 690;
const GUESSES = ['-1000000000000000', '1000000000000000', '999999999999999'];
const SHOTS = process.env.WITS_SHOTS;
const PARK_Y = 440;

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

/** Bays drawn this round: every player in a different, valid bay with both workers at home in it. */
function bayDraw(data, players) {
  const bays = players.map((id) => data.bays[id]);
  expect(new Set(bays).size, 'no two players share a bay').toBe(players.length);
  for (const bay of bays) expect(Number.isInteger(bay) && bay >= 0 && bay < players.length).toBe(true);
  for (const id of players) {
    const [one, two] = [worker(data, id, 1), worker(data, id, 2)];
    expect(one.home.y).toBe(two.home.y);
    expect(two.home.x - one.home.x, 'worker 1 left of worker 2 in its own bay').toBeGreaterThan(0);
    expect(Math.floor((one.home.x - 20) / ((1600 - 40) / players.length))).toBe(data.bays[id]);
  }
  return bays;
}

test('a PVP round shouts when to load chips, counts down 5 s, then right click moves, left click punches and sliders follow the start row', async ({ browser }) => {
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
    console.log('lobby checkbox rows', JSON.stringify(rows));
    expect(rows[1]).toEqual(rows[0]);
    await snap(a.locator('#settings fieldset').first(), 'lobby-checkboxes');

    await a.getByLabel(/PVP/).check();
    await expect(a.getByLabel('Bet seconds')).toHaveValue('30');
    await a.getByLabel('Guess seconds').fill('15');
    await expect(b.locator('#pvp-note')).toContainText('right click moves and left click punches');
    await expect(b.locator('#pvp-note')).toContainText('left click fires worker 2 at the cursor');
    await a.getByRole('button', { name: 'Start game' }).click();
    await a.locator('.choices button').first().click();
    await submitGuesses(pages);
    for (const page of pages) {
      await expect(page.locator('#arena')).toBeVisible({ timeout: 20_000 });
      expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
      const arena = await page.locator('#arena').boundingBox();
      expect(arena.y + arena.height).toBeLessThanOrEqual(page.viewportSize().height);
    }

    // The loading stage: a banner first, then 3, 2, 1 over the Controls card, with every worker held in its bay.
    const [aria, bex] = [await me(a), await me(b)];
    const players = [aria, bex, await me(c)];
    const opening = await inspect(a);
    expect(opening.loading).toBe(true);
    expect(opening.liveAt - opening.t, 'about 5 s of loading left when the arena opens').toBeGreaterThan(RULES.loadMs - 1_500);
    const firstBays = bayDraw(opening, players);
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', 'load');
    await expect(a.locator('#go-banner')).toBeVisible();
    await expect(a.locator('#go-banner')).toContainText(/Load your chips/i);
    await expect(a.locator('#go-banner')).toContainText('Drag the sliders now');
    await expect(a.locator('.go-controls h2')).toHaveText('Controls');
    await expect(a.locator('.go-legend li')).toHaveCount(3);
    await a.keyboard.down('w');
    await clickArena(a, 540, 610, 'right');
    await clickArena(a, 700, 400, 'left');
    await a.waitForTimeout(500);
    const frozen = await inspect(a);
    expect(frozen.loading, 'still inside the 5 second stage').toBe(true);
    const mine = frozen.workers.filter((candidate) => candidate.owner === aria);
    expect(mine.map(atHome)).toEqual([true, true]);
    expect(mine.map((candidate) => candidate.punchReadyAt <= frozen.t)).toEqual([true, true]);
    await expect(a.locator('#timer')).toHaveText(/0:(30|2\d)/);
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', /^[123]$/, { timeout: 4_000 });
    await expect(a.locator('#go-number')).toHaveText(/^[123]$/);
    await expect(a.locator('#go-banner')).toBeVisible();
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '0', { timeout: 4_000 });
    await expect(a.locator('#go-number')).toHaveText('GO!');
    const went = await inspect(a);
    expect(went.now - went.liveAt).toBeLessThan(800);

    // The key strip states the mapping per worker, in the player's colour.
    const strip = a.locator('.arena-keys');
    await expect(strip.locator('.ctl[data-worker="1"] .who')).toHaveText('Worker 1');
    await expect(strip.locator('.ctl[data-worker="2"] .who')).toHaveText('Worker 2');
    await expect(strip.locator('.ctl[data-worker="1"] kbd:visible')).toHaveText(['W', 'A', 'S', 'D', 'Space']);
    await expect(strip.locator('.ctl[data-worker="2"] kbd:visible')).toHaveText(['Right click', 'Left click']);
    await expect(strip.locator('.ctl[data-worker="2"] .how:visible')).toHaveText(['Right click move', 'Left click punch']);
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
    }, { timeout: 22_000 }).toEqual([[540, 610], [580, 610]]);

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

    // Round two: Aria's guess won, so she has cash to load during the countdown, and every player draws a new bay.
    await nextRound(pages);
    await expect(a.locator('#arena')).toBeVisible({ timeout: 25_000 });
    const secondBays = bayDraw(await inspect(a), players);
    console.log('bays by round', JSON.stringify({ round1: firstBays, round2: secondBays }));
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
    await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '', { timeout: 8_000 });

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

test.describe('with power-ups laid out per worker', () => {
  test.use({ baseURL: SEEDED_URL });

  // Seeds (playwright.config): above each worker 1 a freeze gun at 70 and a bolt at 230; above each worker 2 a red fist at 70 and a gun at 150.
  test('the bolt triples speed, the red fist stuns and drops chips, and the freeze gun fires from both workers', async ({ browser }) => {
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
      const [aria, bex, cy] = ids;
      ids.forEach((id, i) => byOwner.set(id, pages[i]));
      const opening = await inspect(a);
      const firstBays = bayDraw(opening, ids);
      expect(opening.powerups.map(({ kind }) => kind).sort()).toEqual(['boost', 'freeze', 'freeze', 'stun'].flatMap((kind) => [kind, kind, kind]).sort());
      await snap(a.locator('#arena'), 'round1-bays');
      const home = (owner, slot) => worker(opening, owner, slot).home;
      await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '0', { timeout: 8_000 });

      // Round 1, at GO: Bex walks worker 1 up through its gun and bolt, Aria sends worker 2 up through its red fist and
      // gun, and Cy parks worker 2 in Bex's column as a target for worker 1's shot.
      await b.keyboard.down('w');
      await clickArena(a, home(aria, 2).x, 560, 'right');
      await clickArena(c, home(bex, 1).x, PARK_Y, 'right');

      const armed = await waitFor(a, (data) => worker(data, aria, 2).stunCharges === 3 && worker(data, aria, 2).freezeShots === 1, 8_000);
      const column = home(aria, 2).x;
      expect(armed.powerups.filter((item) => item.x === column), 'both power-ups in its column were taken').toEqual([]);
      await expect(a.locator('.arena-keys .ctl[data-worker="2"] .power')).toHaveText('Stun fists ×3Freeze gun');
      await expect(a.locator('.arena-keys .ctl[data-worker="2"] .how:visible')).toHaveText(['Right click move', 'Left click freeze shot at cursor']);
      await a.waitForTimeout(250);
      await snap(a.locator('#arena'), 'blue-fists');

      // The bolt: measure worker 1's speed from the server's own positions while the sprint runs.
      const sprinting = await waitFor(b, (data) => worker(data, bex, 1).boostUntil > data.t + 2_000, 12_000, 'Bex worker 1 picks up the bolt');
      expect(worker(sprinting, bex, 1).freezeShots, 'the gun below the bolt came first').toBe(1);
      const samples = [];
      for (let i = 0; i < 12; i += 1) {
        const data = await inspect(b);
        const runner = worker(data, bex, 1);
        if (runner.boostUntil > data.t && !samples.some((sample) => sample.t === data.t)) samples.push({ t: data.t, y: runner.y });
        await b.waitForTimeout(120);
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
      await waitFor(b, (data) => worker(data, bex, 1).boostUntil <= data.t || worker(data, bex, 1).y < 120, 4_000);
      await b.keyboard.up('w');

      // Worker 2 fires at the clicked point: Aria aims at Bex's idle worker 2 in its bay.
      const target = home(bex, 2);
      await clickArena(a, target.x, target.y, 'left');
      const flying = await waitFor(a, (data) => data.shots.length > 0, 1_000, 'a shot is in flight');
      await snap(a.locator('#arena'), 'projectile-worker2');
      expect(worker(flying, aria, 2).freezeShots).toBe(0);
      expect(worker(flying, aria, 2).stunCharges, 'a freeze shot does not spend a stun charge').toBe(3);
      const iced = await waitFor(a, (data) => data.events.some((event) => event.type === 'shot' && event.by === aria + ':2'), 4_000);
      const shot = iced.events.find((event) => event.type === 'shot' && event.by === aria + ':2');
      expect(shot.outcome).toBe('freeze');
      expect(shot.on.split(':')[0]).not.toBe(aria);
      const victim = worker(iced, ...shot.on.split(':').map((part, i) => i ? Number(part) : part));
      expect(victim.frozenUntil - iced.t).toBeGreaterThan(RULES.freezeMs - 600);
      expect(victim.stunUntil, 'frozen counts as stunned').toBeGreaterThanOrEqual(victim.frozenUntil);
      await a.waitForTimeout(300);
      await snap(a.locator('#arena'), 'frozen-worker');
      console.log('worker 2 shot', JSON.stringify(shot));

      // Worker 1 fires the way it faces: Bex taps S to face down at Cy's worker 2, parked in its column, then presses Space.
      await waitFor(b, (data) => Math.hypot(worker(data, cy, 2).x - home(bex, 1).x, worker(data, cy, 2).y - PARK_Y) < 1, 40_000, 'Cy worker 2 parks below Bex worker 1');
      await b.keyboard.down('s');
      await b.waitForTimeout(90);
      await b.keyboard.up('s');
      await b.waitForTimeout(150);
      await b.keyboard.press('Space');
      await waitFor(b, (data) => data.shots.length > 0, 1_000, 'worker 1 shot in flight');
      await snap(b.locator('#arena'), 'projectile-worker1');
      const down = await waitFor(b, (data) => data.events.some((event) => event.type === 'shot' && event.by === bex + ':1'), 3_000);
      expect(down.events.find((event) => event.type === 'shot' && event.by === bex + ':1')).toMatchObject({ on: cy + ':2', outcome: 'freeze' });
      expect(worker(down, cy, 2).frozenUntil).toBeGreaterThan(down.t);
      await expect(c.locator('#notice')).toContainText('Worker 2 is frozen');
      await waitFor(c, (data) => worker(data, cy, 2).frozenUntil <= data.t, 4_000, 'the freeze lasts 3 s');

      // Round 2: Aria won round 1, so she loads chips and her workers wait in her bay. The rival in the next bay
      // stuns one with a red-fist punch, freezes it with worker 1's gun, and smashes it while it is frozen.
      await expect(a.locator('#ready')).toBeEnabled({ timeout: 70_000 });
      await nextRound(pages);
      await expect(a.locator('#arena')).toBeVisible({ timeout: 25_000 });
      const reopened = await inspect(a);
      const secondBays = bayDraw(reopened, ids);
      console.log('bays by round', JSON.stringify({ round1: firstBays, round2: secondBays }));
      await expect(a.locator('#go-banner')).toBeVisible();
      const ariaBay = reopened.bays[aria];
      const rival = [bex, cy].find((id) => Math.abs(reopened.bays[id] - ariaBay) === 1);
      const side = Math.sign(reopened.bays[rival] - ariaBay);
      const prey = side > 0 ? 2 : 1;
      // The prey carries $200 so it still has a chip to drop after the stun.
      await a.locator(`.load[data-slot="${3 - prey}"] input`).fill('1');
      await expect.poll(async () => worker(await inspect(a), aria, 3 - prey).chips, { timeout: 2_500 }).toBe(100);
      await a.locator(`.load[data-slot="${prey}"] input`).fill('2');
      await expect.poll(async () => worker(await inspect(a), aria, prey).chips, { timeout: 2_500 }).toBe(200);
      const loading = await inspect(a);
      expect(loading.loading, 'both loads landed inside the loading stage').toBe(true);
      await snap(a, 'loading-banner');
      await expect(a.locator('#arena-go')).toHaveAttribute('data-step', '0', { timeout: 8_000 });
      await snap(a.locator('#arena'), 'round2-bays');

      const page = byOwner.get(rival);
      const spot = worker(reopened, aria, prey).home;
      const own = (slot) => worker(reopened, rival, slot).home;
      await clickArena(page, own(2).x, 640, 'right');
      await waitFor(page, (data) => worker(data, rival, 2).stunCharges === 3, 6_000, 'the rival worker 2 takes the red fist');
      await clickArena(page, own(2).x, 712, 'right');
      await waitFor(page, (data) => worker(data, rival, 2).y > 711, 4_000);
      await clickArena(page, spot.x + side * 45, 712, 'right');
      await page.keyboard.down('w');
      await waitFor(page, (data) => worker(data, rival, 1).freezeShots === 1, 4_000, 'the rival worker 1 takes the gun');
      await page.keyboard.up('w');
      await page.keyboard.down('s');
      await waitFor(page, (data) => worker(data, rival, 1).y > 718, 4_000);
      await page.keyboard.up('s');
      await waitFor(page, (data) => Math.abs(worker(data, rival, 2).x - spot.x - side * 45) < 1, 20_000, 'the rival worker 2 stands beside Aria');
      await page.waitForTimeout(250);
      await snap(page.locator('#arena'), 'blue-fists-closing-in');

      const before = BigInt(worker(await inspect(page), aria, prey).chips);
      await clickArena(page, spot.x, spot.y, 'left');
      const stunned = await waitFor(page, (data) => data.events.some((event) => event.type === 'punch' && event.by === rival + ':2'), 2_000);
      const blow = stunned.events.find((event) => event.type === 'punch' && event.by === rival + ':2');
      expect(blow, 'one charged punch is a full stun').toMatchObject({ on: aria + ':' + prey, outcome: 'stun' });
      // The chip scatters beside the attacker, which may scoop it up at once, so the drop shows in the stack and the event.
      const dropped = await waitFor(page, (data) => BigInt(worker(data, aria, prey).chips) < before, 2_000, 'the stunned worker drops a chip');
      expect(dropped.events.some((event) => event.type === 'drop' && event.by === aria + ':' + prey)).toBe(true);
      expect(worker(dropped, rival, 2).stunCharges).toBe(2);
      console.log('charged punch', JSON.stringify({ blow, chipsBefore: String(before), chipsAfter: worker(dropped, aria, prey).chips, ground: dropped.ground }));
      await snap(page.locator('#arena'), 'red-stun-drop');

      await page.waitForTimeout(650);
      await page.keyboard.down(side > 0 ? 'a' : 'd');
      await page.waitForTimeout(70);
      await page.keyboard.up(side > 0 ? 'a' : 'd');
      await page.waitForTimeout(150);
      await page.keyboard.press('Space');
      await waitFor(page, (data) => data.shots.length > 0, 1_000, 'worker 1 shot in flight along the start row');
      await snap(page.locator('#arena'), 'projectile-start-row');
      const frozenPrey = await waitFor(page, (data) => worker(data, aria, prey).frozenUntil > data.t, 3_000, 'Aria worker frozen');
      expect(frozenPrey.events.find((event) => event.type === 'shot' && event.by === rival + ':1')).toMatchObject({ on: aria + ':' + prey, outcome: 'freeze' });
      await snap(a.locator('#arena'), 'frozen-loaded-worker');
      const chipsFrozen = BigInt(worker(frozenPrey, aria, prey).chips);
      await clickArena(page, spot.x, spot.y, 'left');
      const smashed = await waitFor(page, (data) => data.events.some((event) => event.outcome === 'smash'), 2_000);
      expect(smashed.events.find((event) => event.outcome === 'smash')).toMatchObject({ type: 'punch', by: rival + ':2', on: aria + ':' + prey });
      const smashDrop = await waitFor(page, (data) => BigInt(worker(data, aria, prey).chips) < chipsFrozen, 2_000, 'a hit on a frozen worker drops a chip');
      expect(smashDrop.events.filter((event) => event.type === 'drop' && event.by === aria + ':' + prey)).toHaveLength(2);
      console.log('frozen smash', JSON.stringify({ chipsFrozen: String(chipsFrozen), chipsAfter: worker(smashDrop, aria, prey).chips, charges: worker(smashDrop, rival, 2).stunCharges }));
      await expect(a.locator('#notice')).toContainText(/smashed|dropped/);
      await snap(page.locator('#arena'), 'frozen-smash-drop');
      await waitFor(a, (data) => worker(data, aria, prey).frozenUntil <= data.t, 4_000);

      expect(errors).toEqual([]);
    } finally {
      await Promise.all(pages.map((one) => one.context().close()));
    }
  });
});
