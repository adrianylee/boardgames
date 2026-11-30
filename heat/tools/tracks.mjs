import {TRACKS, getTrack, clearance} from '../public/tracks.js';
import fs from 'node:fs';

const out = process.argv[2];
let bad = 0;
const svgs = [];
for (const def of TRACKS) {
  let t;
  try { t = getTrack(def.id); } catch (e) { console.log(`${def.id}: ${e.message}`); bad++; continue; }
  const c = clearance(t);
  const ok = c.min >= 1.7;
  if (!ok) bad++;
  const kind = t.long ? 'long' : 'short';
  console.log(`${ok ? 'ok ' : 'BAD'} ${t.id.padEnd(12)} ${String(t.length).padStart(3)} spaces ${kind} laps ${t.laps.join('-')} clearance ${c.min.toFixed(2)} at ${c.where?.map(d => d.toFixed(1)).join('/')}`);
  console.log('    ' + t.corners.map(k => `T${k.n} ${k.name} @${k.line} lim ${k.limit}`).join(' | '));
  const {minX, maxX, minY, maxY} = t.bounds;
  const pad = 2, w = maxX - minX + pad * 2, h = maxY - minY + pad * 2;
  const path = t.points.map((p, i) => `${i ? 'L' : 'M'}${(p.x - minX + pad).toFixed(2)},${(maxY - p.y + pad).toFixed(2)}`).join('');
  const ticks = [...Array(t.length)].map((_, i) => { const p = t.at(i); return `<circle cx="${(p.x - minX + pad).toFixed(2)}" cy="${(maxY - p.y + pad).toFixed(2)}" r="0.08" fill="#fff"/>`; }).join('');
  const corners = t.corners.map(k => { const p = t.at(k.line); return `<circle cx="${(p.x - minX + pad).toFixed(2)}" cy="${(maxY - p.y + pad).toFixed(2)}" r="0.55" fill="#d8463a"/><text x="${(p.x - minX + pad).toFixed(2)}" y="${(maxY - p.y + pad + 0.22).toFixed(2)}" font-size="0.6" text-anchor="middle" fill="#fff">${k.limit}</text><text x="${(p.x - minX + pad + 0.8).toFixed(2)}" y="${(maxY - p.y + pad - 0.6).toFixed(2)}" font-size="0.55" fill="#222">T${k.n}</text>`; }).join('');
  const s0 = t.at(0);
  svgs.push(`<figure><figcaption>${t.name} · ${t.length} spaces · laps ${t.laps.join('-')} · clearance ${c.min.toFixed(2)}</figcaption><svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" width="${(w * 22).toFixed(0)}"><path d="${path}" fill="none" stroke="#555" stroke-width="1.1" stroke-linejoin="round"/>${ticks}<rect x="${(s0.x - minX + pad - 0.1).toFixed(2)}" y="${(maxY - s0.y + pad - 0.6).toFixed(2)}" width="0.2" height="1.2" fill="#e9b213"/>${corners}</svg></figure>`);
}
if (out) fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><style>body{font:14px system-ui;background:#f1e6cf;display:flex;flex-wrap:wrap;gap:20px;padding:20px}figure{background:#9fc777;margin:0;padding:10px;border-radius:12px}</style>${svgs.join('')}`);
process.exit(bad ? 1 : 0);
