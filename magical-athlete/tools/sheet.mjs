// Renders the racer contact sheet to a PNG. Usage: node tools/sheet.mjs <out.png> [ids=a,b,c] [cols=8] [names=0]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, serveDir } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] ?? 'sheet.png'), query = process.argv.slice(3).join('&');
const cols = +(query.match(/cols=(\d+)/)?.[1] ?? 8);
const site = await serveDir(root), chrome = await launch();
try {
  const page = await chrome.newPage({ width: cols * 190 + 30, height: 900 });
  await page.goto(`${site.url}/tools/sheet.html?${query}`);
  await page.waitFor('window.READY === true');
  await page.shot(out, true);
  console.log('saved', out, page.errors.length ? 'ERRORS ' + JSON.stringify(page.errors) : 'no console errors');
} finally { await chrome.close(); site.close(); }
