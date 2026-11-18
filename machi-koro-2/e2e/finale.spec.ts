import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { join } from 'node:path';
import { finaleTimeline } from '../src/client/city3d/finale.ts';
import type { GameView, TableCity } from '../src/game/view.ts';
import type { TableControls } from '../src/worker/controls.ts';

const names = ['Aki', 'Ren', 'Mio', 'Sol', 'Tae'];
const towns = [
  { 'wheat-field': 3, bakery: 2, cafe: 1, forest: 1 },
  { 'wheat-field': 2, 'flower-garden': 2, 'convenience-store': 1, vineyard: 1 },
  { bakery: 3, 'corn-field': 2, 'hamburger-stand': 1 },
  { forest: 2, mine: 1, 'apple-orchard': 2, 'sushi-bar': 1 },
  { 'wheat-field': 2, 'furniture-factory': 1, 'family-restaurant': 1, winery: 1 },
];
const landmarks = [['museum', 'radio-tower', 'temple'], ['park'], ['airport'], [], ['observatory']];

function city(index: number, winner: boolean): TableCity {
  return {
    id: names[index].toLowerCase(), name: names[index], coins: 4 + index,
    establishments: Object.entries(towns[index]).map(([id, count]) => ({ id, count })),
    landmarks: (winner ? landmarks[0] : landmarks[index === 0 ? 1 : index]).map(id => ({ id, count: 1 })),
  };
}

/** Serves one seat a table that ends on command, through a mocked room socket. */
async function seatAt(page: Page, seats: number, viewer: number, winner: number) {
  const roomId = 'c'.repeat(32);
  await page.addInitScript(id => {
    localStorage.setItem(`machi-seat:${id}`, 'c'.repeat(64));
    // A player who chose 2D for their city is still put in 3D when the game ends.
    localStorage.setItem('machi-city-view', '2d');
  }, roomId);
  const cities = Array.from({ length: seats }, (_, index) => city(index, index === winner));
  const empty = { remaining: 0, stacks: [] };
  const game: GameView = {
    phase: 'build', activePlayerId: cities[winner].id, openingRound: 3, dice: [4], version: 40, choice: null, winner: null,
    events: [], supply: { low: empty, high: empty, landmarks: empty }, cities, legalBuilds: {},
  };
  const controls: TableControls = { revision: 0, celebrations: [] };
  let emit = () => {};
  await page.routeWebSocket(`**/api/rooms/${roomId}`, socket => {
    emit = () => socket.send(JSON.stringify({
      type: 'room', self: cities[viewer].id, hostId: cities[0].id, chat: [],
      players: cities.map(entry => ({ id: entry.id, name: entry.name, online: true })), game, controls,
    }));
    socket.onMessage(message => {
      const command = JSON.parse(String(message));
      if (command.type === 'congratulate') controls.celebrations!.push({ id: controls.celebrations!.length + 1, count: 1, at: Date.now(), sound: 0 });
      emit();
    });
  });
  await page.goto(`/room/${roomId}`);
  await expect(page.getByRole('region', { name: 'Player city' })).toBeVisible();
  await expect(page.getByRole('button', { name: '2D', pressed: true })).toBeVisible();
  // Loads the 3D chunk now: a lazy chunk arriving under the held clock would wait on React's fallback timer.
  await page.getByRole('button', { name: '3D' }).click();
  await expect(page.getByRole('region', { name: 'Player city' }).locator('canvas')).toBeAttached();
  await page.getByRole('button', { name: '2D' }).click();
  await expect(page.getByRole('region', { name: 'Player city' }).locator('canvas')).toHaveCount(0);
  return {
    finish() {
      game.phase = 'finished';
      game.winner = cities[winner].id;
      game.version++;
      emit();
    },
  };
}

const frames = process.env.FINALE_FRAMES;

const runs = [
  { seats: 5, viewer: 2, winner: 2, width: 1440, height: 900 },
  { seats: 5, viewer: 0, winner: 2, width: 1440, height: 900 },
  { seats: 5, viewer: 2, winner: 2, width: 375, height: 812 },
  { seats: 5, viewer: 4, winner: 2, width: 375, height: 812 },
  { seats: 2, viewer: 1, winner: 1, width: 1440, height: 900 },
  { seats: 2, viewer: 0, winner: 1, width: 375, height: 812 },
  { seats: 3, viewer: 0, winner: 0, width: 1440, height: 900 },
  { seats: 4, viewer: 1, winner: 3, width: 375, height: 812 },
];

for (const { seats, viewer, winner, width, height } of runs) {
  const role = viewer === winner ? 'winner' : 'loser';
  test(`${seats}-player finale from a ${role}'s seat at ${width}x${height}: 3D, missiles from the winner, pull back`, async ({ browser }, info) => {
    test.setTimeout(240_000);
    const page = await browser.newPage({ viewport: { width, height } });
    await page.clock.install();
    const table = await seatAt(page, seats, viewer, winner);
    // With the clock held, the finale starts at one known instant and every frame below lands on its beat.
    await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000);
    table.finish();
    const finale = page.getByRole('region', { name: 'Final cities' });
    await expect(finale.locator('canvas')).toBeAttached();
    await expect(finale.getByRole('button', { name: '3D', pressed: true })).toBeVisible();
    await expect(finale.locator('[data-city-label]')).toHaveCount(seats);

    let elapsed = 0;
    const shots: string[] = [];
    async function at(ms: number, name: string) {
      await page.clock.runFor(ms - elapsed);
      elapsed = ms;
      await finale.scrollIntoViewIfNeeded();
      const file = join(frames ?? info.outputDir, `${seats}p-${role}-${width}x${height}-${String(shots.length + 1).padStart(2, '0')}-${name}.png`);
      await finale.screenshot({ path: file });
      shots.push(file);
    }
    // The results panel scrolls itself into view on the first tick; the finale is then brought back into view.
    await at(50, 'start');
    const { strikes, end } = finaleTimeline(seats - 1);
    const filmed = strikes.length > 1 ? [0, strikes.length - 1] : [0];
    for (const index of filmed) {
      const { spawnAt, launchAt, impactAt } = strikes[index];
      await at(spawnAt + 450, `missile${index + 1}-spawn`);
      await at(launchAt - 60, `missile${index + 1}-armed`);
      await at(launchAt + 700, `missile${index + 1}-midflight`);
      await at(impactAt + 350, `missile${index + 1}-impact`);
    }
    await at(end + 400, 'pulled-back');
    await expect(finale.locator('[data-city-label]')).toHaveCount(seats);

    if (role === 'winner' && width === 1440 && seats === 5) {
      await page.getByRole('button', { name: 'Congratulate' }).click();
      await expect(page.locator('.confetti-full canvas')).toHaveCount(1);
      await page.clock.runFor(650);
      await page.screenshot({ path: join(frames ?? info.outputDir, 'streamers-1440x900.png') });
    }

    await finale.getByRole('button', { name: '2D' }).click();
    await expect(page.getByRole('region', { name: 'Market' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Final cities' })).toHaveCount(0);
    await page.getByRole('button', { name: '3D' }).first().click();
    await expect(page.getByRole('region', { name: 'Final cities' })).toBeVisible();
    await page.close();
  });
}

test('the landing page and the header carry the Dice Mogul 2 name', async ({ page }, info) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Dice Mogul 2');
  await expect(page.getByRole('heading', { name: 'Dice Mogul 2' })).toBeVisible();
  await expect(page.locator('.brand')).toHaveText('Dice Mogul 2');
  await expect(page.getByText(/This free fan-made version of Machi Koro 2/)).toBeVisible();
  await page.screenshot({ path: join(frames ?? info.outputDir, 'landing-1440x900.png') });
  await page.locator('.masthead').screenshot({ path: join(frames ?? info.outputDir, 'header-top-left.png') });
});
