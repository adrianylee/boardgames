import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {dirname, resolve, extname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const args = process.argv.slice(2);
const option = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
const root = resolve(option('--root') || resolve(dirname(fileURLToPath(import.meta.url)), '../..'));
const output = resolve(option('--output') || resolve(root, 'hub/public/art/covers'));
const {ARTWORKS} = await import(pathToFileURL(resolve(root, 'modern-art/public/card-art.js')));
const xml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'}[char]));

async function image(src) {
  const bytes = await readFile(resolve(root, 'modern-art/public', src.replace(/^\//, '')));
  const mime = extname(src) === '.svg' ? 'image/svg+xml' : 'image/png';
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

const artworks = [0, 1, 2, 3, 4].map(artist => ARTWORKS.find(work => work.artist === artist));
const modernFrames = await Promise.all(artworks.map(async (work, index) => {
  const x = 31 + index * 149;
  return `<g>
    <rect x="${x + 5}" y="238" width="140" height="216" fill="#182d2c" opacity=".13"/>
    <rect x="${x}" y="231" width="140" height="216" rx="2" fill="#a77b43"/>
    <rect x="${x + 5}" y="236" width="130" height="206" fill="#e6d5ad"/>
    <rect x="${x + 10}" y="241" width="120" height="196" fill="#fffdf5"/>
    <image href="${await image(work.src)}" x="${x + 16}" y="249" width="108" height="180" preserveAspectRatio="xMidYMid meet"><title>${xml(work.title)}</title></image>
    <path d="M${x + 57} 232l13-29 13 29" fill="none" stroke="#6a746b" stroke-width="1.5"/>
  </g>`;
}));

const modern = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600" role="img" aria-labelledby="cover-title cover-desc">
  <title id="cover-title">Modern Art</title>
  <desc id="cover-desc">The Salon gallery with five real artworks: Big Baby, an origami boat, Chapter House, Nigiri Egg, and Long Shot horse one.</desc>
  <rect width="800" height="600" fill="#f3f0e5"/>
  <path d="M0 502H800V600H0Z" fill="#e1ded1"/>
  <path d="M0 499H800" stroke="#bfc4b8" stroke-width="4"/>
  <path d="M0 514H800" stroke="#faf8ed" stroke-width="3"/>
  <text x="400" y="69" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" letter-spacing="7" fill="#546d65">THE SALON</text>
  <text x="400" y="160" text-anchor="middle" font-family="Georgia, serif" font-size="88" fill="#172d2b">Modern Art</text>
  <path d="M322 188H478" stroke="#c38a4d" stroke-width="3"/>
  ${modernFrames.join('\n')}
  <text x="400" y="558" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" letter-spacing="5" fill="#53685e">FIVE COLLECTIONS · ONE AUCTION HOUSE</text>
</svg>
`;

const sprite = await readFile(resolve(root, 'avalon/public/art/coup.svg'), 'utf8');
const spriteDefinitions = sprite.replace(/^\s*<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
const dossiers = [
  {x:107, y:239, angle:-7, portrait:'m0'},
  {x:313, y:216, angle:3, portrait:'m2'},
  {x:519, y:240, angle:7, portrait:'m4'}
].map(({x,y,angle,portrait}, index) => `<g transform="translate(${x} ${y}) rotate(${angle} 87 126)">
  <rect x="6" y="8" width="174" height="252" rx="2" fill="#251d16" opacity=".3"/>
  <rect width="174" height="252" rx="2" fill="#efe3be"/>
  <rect x="12" y="17" width="150" height="180" fill="#d1c29d" stroke="#9e8960"/>
  <use href="#${portrait}" x="12" y="17" width="150" height="180"/>
  <text x="87" y="226" text-anchor="middle" font-family="Courier New, monospace" font-size="17" font-weight="bold" fill="#273137">DOSSIER 0${index+1}</text>
  <path d="M23 236H151" stroke="#a48d62"/>
  <circle cx="87" cy="7" r="7" fill="#601f1c"/>
  <circle cx="85" cy="5" r="2" fill="#d88570"/>
</g>`).join('\n');

const avalon = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600" role="img" aria-labelledby="cover-title cover-desc">
  <title id="cover-title">Avalon</title>
  <desc id="cover-desc">The Dossier council. Three original Coup mugshot portraits pinned to a cork board beneath the Avalon title.</desc>
  ${spriteDefinitions}
  <defs>
    <pattern id="cork" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#a88550"/><circle cx="2" cy="3" r="1" fill="#6c4d2b" opacity=".22"/><circle cx="9" cy="8" r="1.5" fill="#e2c58a" opacity=".3"/></pattern>
  </defs>
  <rect width="800" height="600" fill="#34261d"/>
  <rect x="24" y="190" width="752" height="385" fill="url(#cork)" stroke="#785b36" stroke-width="6"/>
  <text x="400" y="53" text-anchor="middle" font-family="Courier New, monospace" font-size="17" letter-spacing="7" fill="#d5c39a">THE COUNCIL</text>
  <text x="400" y="147" text-anchor="middle" font-family="Georgia, serif" font-size="94" font-weight="bold" letter-spacing="10" fill="#f1e5bf">AVALON</text>
  <path d="M325 170H475" stroke="#aa4231" stroke-width="3"/>
  <path d="M180 330L605 380M400 300L650 360M200 360L385 400" stroke="#8e3328" stroke-width="2" opacity=".8"/>
  ${dossiers}
  <text x="400" y="551" text-anchor="middle" font-family="Courier New, monospace" font-size="17" font-weight="bold" letter-spacing="4" fill="#34271d">HIDDEN ALLEGIANCES</text>
</svg>
`;

await mkdir(output, {recursive:true});
await writeFile(resolve(output, 'modern-art.svg'), modern);
await writeFile(resolve(output, 'avalon.svg'), avalon);
console.log(`Built Modern Art and Avalon covers in ${output}`);
