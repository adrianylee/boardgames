// Polish screenshots (fonts, banner cure states, distinct pawns) at 1280x720 and 1920x1080 into docs/screens/polish-*.png.
// Needs public/dev/table.html + table.js (see the header of src/client/table/dev.ts) and a static server for public/.
// Usage: node test/client/polish-screens.mjs [baseUrl]   (default http://localhost:8995)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

const base = process.argv[2] ?? 'http://localhost:8995';
const out = join(import.meta.dirname, '..', '..', 'docs', 'screens');
mkdirSync(out, { recursive: true });
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
if (!exe) throw new Error('no Chromium browser found');
const port = 9334;
const proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'plshots-'))}`, '--no-first-run', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('browser did not start');
}
const ws = new WebSocket(await target());
await new Promise((r) => ws.once('open', r));
let id = 0;
const waiting = new Map();
ws.on('message', (m) => {
  const msg = JSON.parse(m);
  if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
});
const cdp = (method, params = {}) => new Promise((res, rej) => {
  const n = ++id;
  waiting.set(n, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
  ws.send(JSON.stringify({ id: n, method, params }));
});
const js = async (expr) => {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${expr}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};
const shot = async (name, clip, scale = 1) => {
  const r = await cdp('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale } } : {}) });
  writeFileSync(join(out, `polish-${name}.png`), Buffer.from(r.data, 'base64'));
};
/** elements that clip their own text: ellipsis or hidden overflow with scrollWidth beyond the box */
const clipped = () => js(`(() => {
  const hits = [];
  for (const e of document.querySelectorAll('.tb *, #app *')) {
    const cs = getComputedStyle(e);
    if (!e.clientWidth || !e.textContent.trim()) continue;
    if ((cs.textOverflow === 'ellipsis' || cs.overflowX === 'hidden') && e.scrollWidth > e.clientWidth + 1 && cs.display !== 'none') hits.push((e.className || e.tagName) + ': ' + e.textContent.trim().slice(0, 40));
  }
  return hits;
})()`);
const families = () => js(`(async () => { await document.fonts.ready; const set = new Set(); for (const e of document.querySelectorAll('body *')) set.add(getComputedStyle(e).fontFamily); return [...set]; })()`);

await cdp('Page.enable');
await cdp('Runtime.enable');
for (const [w, h] of [[1280, 720], [1920, 1080]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });

  await cdp('Page.navigate', { url: `${base}/dev/table.html?seed=42&players=4&clean` });
  await sleep(3500);
  console.log(`${w}: table families`, await families());
  console.log(`${w}: table clipped`, await clipped());
  await js(`(() => { const s = dev.state; ['atlanta', 'miami', 'washington', 'chicago'].forEach((c, i) => { s.players[i].city = c; }); dev.state = s; })()`);
  await sleep(2500);
  await shot(`pawns-${w}`);
  await shot(`fonts-table-${w}`);

  await js(`(() => { const s = dev.state; s.cures.yellow = 'cured'; s.cures.red = 'eradicated'; dev.state = s; })()`);
  await sleep(2500);
  const box = await js(`(() => { const r = document.querySelector('.tb-cures').getBoundingClientRect(); return { x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 }; })()`);
  await shot(`banner-cures-${w}`, box, 3);
  await shot(`banner-${w}`);
  console.log(`${w}: cure markers`, await js(`[...document.querySelectorAll('.tb-cure')].map((e) => e.dataset.state + ':' + e.querySelector('svg')?.dataset.status + ':' + Math.round(e.querySelector('svg').getBoundingClientRect().width))`));
  console.log(`${w}: banner clipped`, await js(`(() => { const t = document.querySelector('.tb-top'); return t.scrollHeight - t.clientHeight; })()`));

  await cdp('Page.navigate', { url: `${base}/?mock&players=4` });
  await sleep(2500);
  console.log(`${w}: lobby families`, await families());
  console.log(`${w}: lobby clipped`, await clipped());
  await shot(`fonts-landing-${w}`);
  await cdp('Page.navigate', { url: `${base}/?mock&as=host&players=4&roleMode=choose` });
  await sleep(2500);
  console.log(`${w}: lobby clipped`, await clipped());
  await shot(`fonts-lobby-${w}`);
}
ws.close();
proc.kill();
