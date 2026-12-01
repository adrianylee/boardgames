import http from 'node:http'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)).replace(/[\/]+$/, '');
const port = Number(process.argv[2] ?? 8977);
const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', css: 'text/css', png: 'image/png' };
const read = async (f, n = 6) => { for (let i = 0; i < n; i++) { try { return await fs.promises.readFile(f); } catch (e) { if (e.code === 'ENOENT' && i > 1) throw e; await new Promise(r => setTimeout(r, 40)); } } throw new Error('read failed'); };
http.createServer(async (q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  try { const d = await read(root + u); r.writeHead(200, { 'content-type': mime[u.split('.').pop()] ?? 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end('nf'); } }).listen(port, () => console.log('up', port));
