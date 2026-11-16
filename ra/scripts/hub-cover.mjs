// Builds Ra's cover for the Game Night hub (../hub/public/art/ra.svg) from the diorama
// tiles themselves, so the card always matches the game. Run: node scripts/hub-cover.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dio = path.join(here, "../public/themes/diorama");
// art.js expects a page: give it just enough of one to build the scenes.
globalThis.window = globalThis;
globalThis.document = { body: { insertAdjacentHTML() {} }, getAnimations: () => [], addEventListener() {} };
globalThis.MutationObserver = class { observe() {} };
for (const f of ["iso.js", "art.js"]) new Function(fs.readFileSync(path.join(dio, f), "utf8"))();

// Static image: drop the arrival-flash overlay, which the page hides with CSS.
const place = (svg, x, y, w, h) => svg.replace(/<path class="dz-eflash"[^>]*\/>/, "").replace("<svg ", `<svg x="${x}" y="${y}" width="${w}" height="${h}" overflow="visible" `);
const tile = (id, x, y, w) => place(DIORAMA.svg(id), x, y, w, w * 1.03);

const W = 800, H = 600;
const tiles = [["pharaoh", 168, 128, 196], ["ra", 286, 40, 228], ["pyramids", 436, 128, 196], ["nile", 52, 214, 182], ["god", 566, 214, 182]];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde9c2"/><stop offset=".55" stop-color="#f8dcaa"/><stop offset="1" stop-color="#f1cc90"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd76a"/><stop offset="1" stop-color="#f2b632"/></linearGradient>
    <radialGradient id="dzShadow"><stop offset="0" stop-color="#2a1608" stop-opacity=".42"/><stop offset="1" stop-color="#2a1608" stop-opacity="0"/></radialGradient>
    <radialGradient id="dzGlow"><stop offset="0" stop-color="#fff2b0" stop-opacity=".95"/><stop offset=".45" stop-color="#ffc24a" stop-opacity=".45"/><stop offset="1" stop-color="#ff9a1e" stop-opacity="0"/></radialGradient>
    <radialGradient id="dzHot"><stop offset="0" stop-color="#fff2b0" stop-opacity=".9"/><stop offset=".5" stop-color="#ff7a1e" stop-opacity=".4"/><stop offset="1" stop-color="#ff5a1e" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <path d="M0 470 110 410 240 455 380 395 540 460 680 412 800 450V600H0z" fill="#e7c48a"/>
  <path d="M110 410 240 455 180 600H0V500z" fill="#dcb377"/><path d="M380 395 540 460 470 600H330z" fill="#dcb377"/>
  <path d="M0 540 250 515 520 548 800 520V600H0z" fill="#d9ad6d"/>
  <path d="M400 250 760 365 400 480 40 365z" fill="#e3c088"/>
  <path d="M40 365 400 480V520L40 405z" fill="#a8743c"/><path d="M760 365 400 480V520L760 405z" fill="#8a5a2b"/>
  ${tiles.map(([id, x, y, w]) => tile(id, x, y, w)).join("\n  ")}
  ${place(DIORAMA.barque().replace(/<ellipse class="dz-ripple[^>]*\/>/g, ""), 600, 22, 170, 123)}
  <g transform="translate(330 512)"><rect y="8" width="140" height="68" rx="10" fill="#5a3a1c"/><rect y="4" width="140" height="68" rx="10" fill="#a86206"/><rect width="140" height="64" rx="10" fill="url(#gold)"/>
    <text x="70" y="54" text-anchor="middle" font-family="Federo,Georgia,'Times New Roman',serif" font-size="58" letter-spacing="6" fill="#c9382c">RA</text></g>
</svg>
`;
const out = path.join(here, "../../hub/public/art/ra.svg");
fs.writeFileSync(out, svg);
console.log(`wrote ${out} (${svg.length} bytes)`);
