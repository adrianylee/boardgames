// Cuts the two extra Spot It symbols out of the user's drawings.
// Usage: node tools/make-symbol-art.mjs   (reads art-src/*.png, writes public/art/*.png)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { inflateSync, deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const MIN_ISLAND = 80;
const BRIDGE_REACH = Number(process.env.REACH ?? 12);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// floor/spread: a backdrop pixel is neutral grey (channels within spread) at or above floor, which covers white and the checker's greys.
// gap: radius of the closing that bridges breaks in the outline, so the flood
// from the edges cannot leak into the character's own white fill.
const JOBS = [
  { src: "art-src/puppy.png", out: "public/art/puppy.png", gap: Number(process.env.PUPPY_GAP ?? 3), floor: 205, spread: 6 },
  { src: "art-src/dog.png", out: "public/art/dog.png", gap: Number(process.env.DOG_GAP ?? 40), floor: 243, spread: 12 },
];

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function decode(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString("latin1", p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; if (data[8] !== 8 || data[12] !== 0 || (ct !== 2 && ct !== 6)) throw new Error("need 8-bit RGB/RGBA, non-interlaced"); }
    if (type === "IDAT") idat.push(data);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * stride + x] = v & 255;
    }
  }
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba[i * 4] = px[i * bpp]; rgba[i * 4 + 1] = px[i * bpp + 1]; rgba[i * 4 + 2] = px[i * bpp + 2]; rgba[i * 4 + 3] = bpp === 4 ? px[i * 4 + 3] : 255; }
  return { w, h, rgba };
}

function encode(w, h, rgba) {
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type, "latin1"), data]), out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); t.copy(out, 4); out.writeUInt32BE(crc(t), 8 + data.length); return out; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

function morph(src, w, h, r, grow) {
  const out = new Uint8Array(w * h), spans = [];
  for (let dy = -r; dy <= r; dy++) spans.push([dy, Math.floor(Math.sqrt(r * r - dy * dy))]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let hit = grow ? 0 : 1;
    scan: for (const [dy, dx] of spans) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) { if (!grow) { hit = 0; break; } continue; }
      for (let xx = Math.max(0, x - dx); xx <= Math.min(w - 1, x + dx); xx++) {
        if (grow ? src[yy * w + xx] : !src[yy * w + xx]) { hit = grow ? 1 : 0; break scan; }
      }
    }
    out[y * w + x] = hit;
  }
  return out;
}

function cutOut({ w, h, rgba }, { gap, floor, spread }) {
  const isBack = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) { const r = rgba[p * 4], g = rgba[p * 4 + 1], b = rgba[p * 4 + 2]; isBack[p] = Math.min(r, g, b) >= floor && Math.max(r, g, b) - Math.min(r, g, b) <= spread ? 1 : 0; }

  const ink = new Uint8Array(w * h); for (let p = 0; p < w * h; p++) ink[p] = 1 - isBack[p];
  const closed = gap > 0 ? morph(morph(ink, w, h, gap, true), w, h, gap, false) : ink;

  const bg = new Uint8Array(w * h), stack = [];
  const seed = (x, y) => { const p = y * w + x; if (!closed[p] && !bg[p]) { bg[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
  for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p / w) | 0;
    if (x > 0) seed(x - 1, y);
    if (x < w - 1) seed(x + 1, y);
    if (y > 0) seed(x, y - 1);
    if (y < h - 1) seed(x, y + 1);
  }

  // The big closing also fills narrow pockets outside the character. A filled run of backdrop pixels is only
  // a real outline gap if it touches the character's enclosed fill; otherwise it is outside and goes transparent.
  const enclosed = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) enclosed[p] = !closed[p] && !bg[p] ? 1 : 0;
  const bridges = [], seen = new Uint8Array(w * h), nbrs = (p) => [p % w > 0 ? p - 1 : -1, p % w < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < w * (h - 1) ? p + w : -1].filter((q) => q >= 0);
  for (let s0 = 0; s0 < w * h; s0++) {
    if (seen[s0] || bg[s0] || !closed[s0] || ink[s0]) continue;
    const comp = [s0]; seen[s0] = 1; let touchesFill = false, touchesOutside = false;
    for (let k = 0; k < comp.length; k++) for (const q of nbrs(comp[k])) {
      if (enclosed[q]) touchesFill = true;
      if (bg[q]) touchesOutside = true;
      if (!seen[q] && !bg[q] && closed[q] && !ink[q]) { seen[q] = 1; comp.push(q); }
    }
    if (touchesOutside && !touchesFill) for (const q of comp) bg[q] = 1;
    else if (touchesOutside) bridges.push(comp);
  }

  // a bridge only needs to reach BRIDGE_REACH px past the real fill or ink; trim the rest so the white doesn't balloon past the outline's ends
  for (const comp of bridges) for (const q of comp) {
    const x = q % w, y = (q / w) | 0; let near = false;
    for (let dy = -BRIDGE_REACH; dy <= BRIDGE_REACH && !near; dy++) for (let dx = -BRIDGE_REACH; dx <= BRIDGE_REACH; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && dx * dx + dy * dy <= BRIDGE_REACH ** 2 && (enclosed[yy * w + xx] || ink[yy * w + xx])) { near = true; break; }
    }
    if (!near) bg[q] = 1;
  }

  // checker leftovers survive as tiny islands outside the character; drop any island smaller than MIN_ISLAND pixels
  const done = new Uint8Array(w * h);
  for (let s0 = 0; s0 < w * h; s0++) {
    if (done[s0] || bg[s0]) continue;
    const comp = [s0]; done[s0] = 1;
    for (let k = 0; k < comp.length; k++) {
      const x = comp[k] % w, y = (comp[k] / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy, q = yy * w + xx;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && !done[q] && !bg[q]) { done[q] = 1; comp.push(q); }
      }
    }
    if (comp.length < MIN_ISLAND) for (const q of comp) bg[q] = 1;
  }

  // soft edge: a fringe pixel is a blend of ink and the backdrop beside it; recover its coverage and ink colour
  const out = new Uint8ClampedArray(w * h * 4), R = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, i = p * 4;
    out[i] = rgba[i]; out[i + 1] = rgba[i + 1]; out[i + 2] = rgba[i + 2]; out[i + 3] = 255;
    if (bg[p]) { out[i + 3] = 0; continue; }
    if (isBack[p]) continue;
    let bi = -1, bd = 1e9;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h || !bg[yy * w + xx]) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; bi = (yy * w + xx) * 4; }
    }
    if (bi < 0) continue;
    const B = [rgba[bi], rgba[bi + 1], rgba[bi + 2]];
    let fi = i, fd = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h || bg[yy * w + xx]) continue;
      const j = (yy * w + xx) * 4, d = (rgba[j] - B[0]) ** 2 + (rgba[j + 1] - B[1]) ** 2 + (rgba[j + 2] - B[2]) ** 2;
      if (d > fd) { fd = d; fi = j; }
    }
    if (fd < 400) continue;
    let num = 0;
    for (let c = 0; c < 3; c++) num += (rgba[i + c] - B[c]) * (rgba[fi + c] - B[c]);
    const a = Math.min(1, Math.max(0, num / fd));
    if (a < 0.02) { out[i + 3] = 0; continue; }
    out[i + 3] = Math.round(a * 255);
    for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, Math.max(0, Math.round(B[c] + (rgba[i + c] - B[c]) / a)));
  }

  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (out[(y * w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, crop = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) crop.set(out.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4), y * cw * 4);
  return { w: cw, h: ch, rgba: crop };
}

mkdirSync(join(root, "public/art"), { recursive: true });
for (const job of JOBS) {
  const img = decode(readFileSync(join(root, job.src))), res = cutOut(img, job);
  writeFileSync(join(root, job.out), encode(res.w, res.h, res.rgba));
  const a = (x, y) => res.rgba[(y * res.w + x) * 4 + 3];
  console.log(`${job.out}  ${img.w}x${img.h} -> ${res.w}x${res.h}  corner alpha TL/TR/BL/BR = ${a(0, 0)}/${a(res.w - 1, 0)}/${a(0, res.h - 1)}/${a(res.w - 1, res.h - 1)}`);
}
