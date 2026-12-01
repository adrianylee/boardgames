// Drives public/dev/table.html in headless Edge or Chrome over CDP and writes docs/screens/table-*.png at 1280x720 and 1920x1080.
// Usage: node test/client/table-screens.mjs [baseUrl]   (default http://localhost:8995, any server for public/)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

const base = process.argv[2] ?? 'http://localhost:8995';
const out = join(import.meta.dirname, '..', '..', 'docs', 'screens');
mkdirSync(out, { recursive: true });
const browsers = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'];
const exe = browsers.find(existsSync);
if (!exe) throw new Error('no Chromium browser found');
const port = 9333;
const proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tbshots-'))}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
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
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
  }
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
const click = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('missing ${sel.replace(/'/g, '')}'); e.click(); return true; })()`);
const report = [];
async function shot(name, w) {
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  const file = join(out, `table-${name}-${w}.png`);
  writeFileSync(file, Buffer.from(r.data, 'base64'));
  report.push(file);
}
/** panels whose boxes intersect: rails, banner, hand must never overlap */
const overlaps = () => js(`(() => {
  const sel = ['.tb-top', '.tb-left', '.tb-right', '.tb-hand'];
  const boxes = sel.map((s) => [s, document.querySelector(s).getBoundingClientRect()]);
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [a, A] = boxes[i], [b, B] = boxes[j];
    if (A.width && B.width && A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) hits.push(a + ' x ' + b);
  }
  return hits;
})()`);

await cdp('Page.enable');
await cdp('Runtime.enable');
for (const [w, hgt] of [[1280, 720], [1920, 1080]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: `${base}/dev/table.html?seed=42&clean` });
  await sleep(3000);
  const o = await overlaps();
  console.log(`${w}x${hgt} panel overlaps:`, o.length ? o : 'none');
  await shot('idle', w);

  await click('[data-row="direct"] button');
  await sleep(600);
  await shot('actions-armed', w);
  await js(`document.querySelector('[data-row="direct"] button').click()`);

  await js(`dev.seat(1)`);
  await sleep(500);
  await shot('actions-offturn', w);
  await js(`dev.seat(null)`);

  await js(`dev.SCENARIOS['Events everywhere']()`);
  await sleep(400);
  await js(`document.querySelectorAll('.tb-hand .tb-card')[1].click(); document.querySelectorAll('.tb-hand .tb-card')[2].click()`);
  await sleep(1200);
  await shot('hand-pulse', w);
  await js(`document.querySelectorAll('.tb-hand .tb-card.sel').forEach((c) => c.click())`);

  await js(`dev.seat(1)`);
  await sleep(300);
  await click('[data-row="event:airlift"] button');
  await sleep(300);
  await js(`document.querySelector('.tb-pawn')?.click()`);
  await sleep(700);
  await shot('event-offturn-airlift', w);
  await js(`dev.seat(null)`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);

  for (let i = 0; i < 3; i++) {
    await js(`dev.botTurn()`);
    await sleep(200);
    await js(`document.querySelector('.tb-skip:not([hidden])')?.click()`);
  }
  await sleep(500);
  await click('[data-fx="pile:infectionDiscard"]');
  await sleep(500);
  await shot('piles-popup', w);
  await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);

  await js(`dev.newGame(42); dev.SCENARIOS['Epidemic']()`);
  await sleep(900);
  await shot('epidemic-drawn', w);
  await sleep(2400);
  await shot('epidemic-1-increase', w);
  await sleep(5000);
  await shot('epidemic-2-infect', w);
  await sleep(5000);
  await shot('epidemic-3-intensify', w);
  await js(`document.querySelector('.tb-skip:not([hidden])')?.click()`);
  await sleep(500);

  await js(`dev.newGame(42); dev.SCENARIOS['Outbreak chain']()`);
  await sleep(1900);
  await shot('outbreak', w);
  await sleep(2200);
  await shot('outbreak-chain', w);
  await js(`document.querySelector('.tb-skip:not([hidden])')?.click()`);
  await sleep(400);

  await js(`dev.newGame(42); dev.SCENARIOS['Low cubes']()`);
  await sleep(500);
  await shot('cubes-low', w);

  await js(`dev.newGame(42); dev.SCENARIOS['Ready to win']()`);
  await sleep(300);
  await click('[data-row="cure"] button');
  await sleep(300);
  await click('[data-row="cure"] .tb-row-body button');
  await sleep(900);
  await shot('cure', w);
  await sleep(2500);
  await shot('win', w);
  await js(`document.querySelector('.tb-skip:not([hidden])')?.click()`);
  await sleep(600);
  await shot('win-modal', w);

  await js(`dev.newGame(42); dev.SCENARIOS['Lose (outbreak 8)']()`);
  await sleep(4300);
  await shot('loss', w);
  await js(`document.querySelector('.tb-skip:not([hidden])')?.click()`);
  await sleep(600);
  await shot('loss-modal', w);

  await js(`dev.newGame(42)`);
  await sleep(300);
  await click('.tb-tool.talk:nth-of-type(2)');
  await sleep(200);
  await click('.tb-tool.talk:nth-of-type(2)');
  await js(`document.querySelector('#devbar button:nth-of-type(3)')?.click()`);
  await sleep(700);
  await shot('table-talk', w);
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 820, height: 900, deviceScaleFactor: 1, mobile: false });
await cdp('Page.navigate', { url: `${base}/dev/table.html?seed=42&clean` });
await sleep(2500);
await shot('narrow', 820);
await js(`document.querySelector('.tb-drawer-btns .tb-tool').click()`);
await sleep(500);
await shot('narrow-drawer', 820);
console.log(report.join('\n'));
ws.close();
proc.kill();
