/* Renders the game's own art for the hub cover: the Terrace Cliffs island mid-game (light and dusk, two framings),
   building card images from buildings3d.js, and apprentice SVGs from apprentices.js, into prototypes/cover-art/.
   The hub-covers page embeds these with @IMG. Needs `wrangler dev` serving public/ at the base URL.
   Usage: node tools/cover-art.mjs [base-url] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startTable, autoStep } from '../src/table.js';
import { getPlayerView } from '../src/engine.js';

const require = createRequire(import.meta.url);
const { chromium } = require((process.env.PLAYWRIGHT_DIR ?? '//wsl.localhost/ubuntu/home/adria/boardgames/board-games/wits-and-wagers/node_modules') + '/playwright');
const BASE = process.argv[2] ?? 'http://127.0.0.1:8791';
const OUT = new URL('../prototypes/cover-art/', import.meta.url);
fs.mkdirSync(OUT, { recursive: true });
const file = (name) => { const u = new URL(name, OUT); return (u.host ? '//' + u.host : '') + decodeURIComponent(u.pathname).replace(/^\/([A-Za-z]:)/, '$1'); };

const g = startTable([], 3, 777);
while (g.state.phase !== 'finished' && (g.state.guildhall.length < 11 || g.state.players.reduce((n, p) => n + p.buildings.length, 0) < 7)) autoStep(g);
const view = getPlayerView(g.state, null);

const page$ = `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@800&display=swap" rel="stylesheet">
<style>html,body{margin:0;height:100%;overflow:hidden}#board{position:fixed;inset:0}#scene{width:100%;height:100%;display:block}#overlay{display:none}</style></head>
<body><div id="board"><canvas id="scene"></canvas><div id="overlay"></div></div>
<script src="/art/apprentices.js"></script><script src="/art/buildings3d.js"></script>
<script type="module">import { Scene, THREE } from '/scene.js'; window.Scene = Scene; window.THREE = THREE; await Scene.init(); window.ready = true;</script></body></html>`;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.route(BASE + '/cover-capture', (r) => r.fulfill({ body: page$, contentType: 'text/html' }));
await page.goto(BASE + '/cover-capture');
await page.waitForFunction(() => window.ready, null, { timeout: 120000 });
await page.evaluate((v) => { Scene.reset(v.players.map((p) => p.id)); Scene.sync(v, false); }, view);
const shots = [
  ['island-wide', false, { az: -0.18, pol: 0.66, zoom: 0.94 }],
  ['island-close', false, { az: 0.32, pol: 0.86, zoom: 0.62 }],
  ['island-dusk', true, { az: -0.3, pol: 0.74, zoom: 0.78 }],
];
for (const [name, dark, v] of shots) {
  await page.evaluate(([dark, v]) => { Scene.setTheme(dark); Scene.setView(v); }, [dark, v]);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: file(name + '.png') });
  console.log(name);
}
const cards = await page.evaluate(async () => Object.fromEntries(await Promise.all(['bld33', 'bld24', 'bld40', 'bld29', 'bld36'].map(async (id) => [id, await ARCH_BUILDINGS.cardImage(id, THREE, 512)]))));
for (const [id, url] of Object.entries(cards)) fs.writeFileSync(file(`card-${id}.png`), Buffer.from(url.split(',')[1], 'base64'));
const names = await page.evaluate(() => ({ b: ['bld33', 'bld24', 'bld40', 'bld29', 'bld36'].map((id) => ARCH_BUILDINGS.name(id)), a: ['app17', 'app09', 'app01'].map((id) => ARCH_APPRENTICES.name(id)) }));
for (const id of ['app17', 'app09', 'app01']) fs.writeFileSync(file(`appr-${id}.svg`), await page.evaluate((id) => ARCH_APPRENTICES.svg(id).replace('<svg', '<svg width="360" height="320"'), id));
console.log(JSON.stringify(names));
await browser.close();
