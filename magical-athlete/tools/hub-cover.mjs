// Builds the hub card cover (800x600 SVG) from the racer art. Usage: node tools/hub-cover.mjs <out.svg>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const pub = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
for (const f of ['art-1.js', 'art-2.js', 'art-3.js', 'art.js']) await import(pathToFileURL(path.join(pub, f)).href);
const A = globalThis.MAArt, INK = '#1d1838';
const cast = [['kraken', 96, 470, 1.05], ['banana', 205, 486, 1.1], ['bigbaby', 322, 500, 1.2], ['longlegs', 446, 506, 1.05], ['flipflop', 566, 500, 1.2], ['hotel', 676, 484, 1.05], ['magicalathlete', 752, 462, 0.9]];
const racer = ([id, x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="34" ry="9" fill="#000" opacity=".25"/>${A.racer(id, { bob: false })}</g>`;
const word = (t, x, y, size, fill, rot) => `<g transform="rotate(${rot} ${x} ${y})" font-family="'Arial Black','Segoe UI Black',Impact,sans-serif" font-weight="900" font-size="${size}" text-anchor="middle" letter-spacing="2">
  <text x="${x + 7}" y="${y + 7}" fill="${INK}">${t}</text><text x="${x}" y="${y}" fill="${fill}" stroke="${INK}" stroke-width="5" paint-order="stroke" stroke-linejoin="round">${t}</text></g>`;
const dots = Array.from({ length: 11 }, (_, r) => Array.from({ length: 15 }, (_, c) => `<circle cx="${28 + c * 54 + (r % 2) * 27}" cy="${26 + r * 54}" r="7" fill="#ffb400"/>`).join('')).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
<defs>${A.defs()}<pattern id="chk" width="28" height="28" patternUnits="userSpaceOnUse"><rect width="28" height="28" fill="#fffaf0"/><rect width="14" height="14" fill="${INK}"/><rect x="14" y="14" width="14" height="14" fill="${INK}"/></pattern>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -9 0 0 0 6.6" result="g"/><feComposite in="SourceGraphic" in2="g" operator="in"/></filter></defs>
<rect width="800" height="600" fill="#ffc72c"/>${dots}
<g filter="url(#grain)">
<path d="M-20 430H820V560H-20Z" fill="${INK}" transform="translate(0 8)"/><path d="M-20 430H820V560H-20Z" fill="#e0572f"/>
<path d="M-20 430H820M-20 560H820" stroke="#fffaf0" stroke-width="8"/><path d="M-20 474H820M-20 517H820" stroke="#fffaf0" stroke-width="3" opacity=".75"/>
${[90, 230, 370, 510, 650].map((x) => `<path d="M${x} 430V560" stroke="#fffaf0" stroke-width="6"/>`).join('')}
<rect x="700" y="430" width="70" height="130" fill="url(#chk)" stroke="${INK}" stroke-width="5"/>
${word('MAGICAL', 330, 150, 104, '#ff4fa0', -4)}${word('ATHLETE', 450, 262, 104, '#fffaf0', -4)}
<g transform="translate(708 78) rotate(12) scale(.88)"><polygon points="${A.K.starPts(74, 52, 12)}" fill="${INK}" transform="translate(6 6)"/><polygon points="${A.K.starPts(74, 52, 12)}" fill="#2f5fe0" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
<text y="-4" text-anchor="middle" font-family="'Arial Black',Impact,sans-serif" font-weight="900" font-size="30" fill="#fffaf0" stroke="${INK}" stroke-width="4" paint-order="stroke">72</text><text y="24" text-anchor="middle" font-family="'Arial Black',Impact,sans-serif" font-weight="900" font-size="17" fill="#fffaf0" stroke="${INK}" stroke-width="3.5" paint-order="stroke">RACERS</text></g>
</g>
${cast.map(racer).join('')}
</svg>`;
fs.writeFileSync(process.argv[2] ?? 'magical-athlete.svg', svg);
console.log('wrote', process.argv[2], svg.length, 'bytes');
