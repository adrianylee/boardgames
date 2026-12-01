import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';
import vm from 'node:vm';
import {ART as sushi} from '../../kaiten-party/public/art.js';
import {deck} from '../src/engine.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(root, '..');
const nativeOnly = process.argv.includes('--native-only');
const context = vm.createContext({document: {fonts: {ready: {then() {}}}}});
context.window = context;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const title = id => id.replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase());
async function load(path) { vm.runInContext(await readFile(resolve(repo,path), 'utf8'), context, {filename:path}); }
function svg(inner, viewBox, label, styles = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${escape(label)}"><title>${escape(label)}</title>${styles ? `<style>${styles}</style>` : ''}${inner}</svg>`;
}
const catalogs = Array.from({length:5}, () => []);
async function native(artist, family, subject, label, content, source) {
  const file = `art/${family}/${subject}.svg`;
  await mkdir(resolve(root,'public',`art/${family}`), {recursive:true});
  await writeFile(resolve(root,'public',file), content);
  catalogs[artist].push({artworkId:`${family}-${subject}`,src:`/${file}`,title:label,subject,provenance:source,contentHash:hash(content)});
}
async function existing(artist, family, subject, label, source) {
  const extension = source.split('.').at(-1);
  const file = `art/${family}/${subject}.${extension}`;
  await mkdir(resolve(root,'public',`art/${family}`), {recursive:true});
  catalogs[artist].push({artworkId:`${family}-${subject}`,src:`/${file}`,title:label,subject,provenance:source,contentHash:hash(await readFile(resolve(root,'public',file)))});
}

await load('magical-athlete/public/art.js');
for (let part=1; part<=6; part++) await load(`magical-athlete/public/art-${part}.js`);
const racers = ['bigbaby','longlegs','flipflop',...Object.keys(context.window.MA_ART_PARTS)].slice(0,12);
for (const id of racers) {
  if (!context.window.MAArt.has(id)) throw Error(`Missing real racer ${id}`);
  const label = ({bigbaby:'Big Baby',longlegs:'Long Legs',flipflop:'Flip Flop'})[id] ?? title(id);
  await native(0,'athlete',id,label,svg(`<defs>${context.window.MAArt.defs()}</defs>${context.window.MAArt.racer(id,{bob:false})}`,'-90 -190 180 210',label),'magical-athlete/public/art.js + art-1.js through art-6.js');
}

await load('sea-salt-and-paper/public/cards.js');
const paperKeys = ['boat','seahorse','fish','penguin','crab','mermaid','jellyfish','lobster','starfish','shark','swimmer','shell','octopus'];
const paperStyle = '.f0{fill:#fffaf0}.f1{fill:#e4d7bf}.f2{fill:#c7b696}.f3{fill:#988b75}.ink{fill:#283d46}.ring{stroke:#283d46;stroke-width:3}';
for (const id of paperKeys) {
  const inner = context.window.ART[id];
  if (!inner) throw Error(`Missing original folded-paper subject ${id}`);
  await native(1,'paper',id,title(id),svg(inner,'0 0 100 100',title(id),paperStyle),'sea-salt-and-paper/public/cards.js');
}

await load('architects/public/art/buildings3d.js');
for (const id of [24,29,33,36,40]) {
  const key = `bld${id}`;
  await existing(2,'architects',key,context.window.ARCH_BUILDINGS.name(key),`architects/prototypes/cover-art/card-${key}.png`);
}
for (const [key,label] of [['island-close','The island workshop'],['island-dusk','The island at dusk'],['island-wide','The complete island']]) await existing(2,'architects',key,label,`architects/prototypes/cover-art/${key}.png`);
await load('architects/public/art/apprentices.js');
for (const id of context.window.ARCH_APPRENTICES.ids.slice(0,6)) await native(2,'architects',id,context.window.ARCH_APPRENTICES.name(id),context.window.ARCH_APPRENTICES.svg(id),'architects/public/art/apprentices.js');

for (const id of Object.keys(sushi).slice(0,15)) await native(3,'kaiten',id,title(id),svg(sushi[id],'0 0 100 80',title(id)),'kaiten-party/public/art.js');

const longShot = [
  ...Array.from({length:8},(_,i) => ({file:`horse-${i+1}.png`,title:`Horse ${i+1}`,subject:`horse-${i+1}`})),
  ...[['ducks','Ducks on the pond'],['racecourse','The oval racecourse'],['grandstand','The grandstand'],['winners-circle','The winner’s circle'],['stables','The stables'],['tote-board','The tote board'],['clubhouse','The clubhouse'],['dice-tray','The dice tray']].map(([subject,label])=>({file:`${subject}.png`,title:label,subject})),
];
let captureManifest;
try { captureManifest = JSON.parse(await readFile(resolve(root,'public/art/long-shot/manifest.json'),'utf8')); }
catch (error) { if (!nativeOnly) throw Error('Capture the sixteen Long Shot subjects before building the complete card catalog. '+error.message); }
for (const spec of longShot) {
  const supplied = captureManifest?.find(entry => entry.file === spec.file);
  let bytes;
  try { bytes = await readFile(resolve(root,'public/art/long-shot',spec.file)); }
  catch (error) { if (!nativeOnly) throw error; }
  catalogs[4].push({artworkId:`long-shot-${spec.subject}`,src:`/art/long-shot/${spec.file}`,title:supplied?.title ?? spec.title,subject:spec.subject,provenance:supplied?.source ?? 'long-shot/public/scene.js, original game scene capture',contentHash:bytes ? hash(bytes) : null});
}

const expected = [12,13,14,15,16];
for (let artist=0; artist<5; artist++) if (catalogs[artist].length !== expected[artist]) throw Error(`Artist ${artist}: expected ${expected[artist]} unique artworks, got ${catalogs[artist].length}`);
const indices = [0,0,0,0,0];
const records = deck().map(card => ({id:card.id,artist:card.artist,type:card.type,...catalogs[card.artist][indices[card.artist]++]}));
if (new Set(records.map(record=>record.artworkId)).size !== 70) throw Error('Artwork identities repeat.');
const completeHashes = records.map(record=>record.contentHash).filter(Boolean);
if (new Set(completeHashes).size !== completeHashes.length) throw Error('Different cards contain identical artwork bytes.');
await writeFile(resolve(root,'public/card-art.js'),`// Generated by tools/build-card-art.mjs from the original game assets.\nexport const ARTWORKS=${JSON.stringify(records,null,2)};\nexport const CARD_ART=Object.fromEntries(ARTWORKS.map(art=>[art.id,art]));\n`);
console.log(`Built ${records.length} card artwork records. ${completeHashes.length} assets present${nativeOnly ? '; native-only build allows pending Long Shot captures' : ''}.`);
