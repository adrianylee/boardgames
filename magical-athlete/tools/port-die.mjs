// Builds public/die.js from the Machi Koro 2 one-die roll, so the two games throw the same die.
// The renderer (dieRenderer.ts) and the physics (seeded, throwFrames and dieFaces in Dice.tsx) are
// copied verbatim with only their TypeScript types stripped. The DOM wiring below follows RolledDice
// in Dice.tsx without React.
// Usage: node tools/port-die.mjs [machi-koro-2/src/client dir] [--check]
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), check = args.includes('--check');
const src = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(here, '../../machi-koro-2/src/client'));
const out = path.join(here, '../public/die.js');

const read = (f) => fs.readFileSync(path.join(src, f), 'utf8').replace(/\r\n/g, '\n');
const strip = (ts) => stripTypeScriptTypes(ts, { mode: 'strip' }).replace(/^export /gm, '').replace(/[ \t]+$/gm, '');
const block = (text, from, to) => {
  const a = text.indexOf(from), b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw Error(`cannot find ${from} in the Machi Koro source`);
  return text.slice(a, b + to.length);
};

const renderer = read('dieRenderer.ts'), dice = read('Dice.tsx');
const copied = [
  '// ---- copied from machi-koro-2/src/client/dieRenderer.ts ----',
  strip(renderer.replace(/^\/\/.*\n\/\/.*\n\n/, '')).trim(),
  '// ---- copied from machi-koro-2/src/client/Dice.tsx ----',
  strip(block(dice, 'const pips = ', ';\n')),
  strip(block(dice, '/** The values on the front', '\n}\n')).trim(),
  strip(block(dice, 'function seeded(', '\n}\n')).trim(),
  strip(block(dice, 'function throwFrames(', '\n}\n')).trim(),
].join('\n\n');

// RolledDice without React: one flight of dice on `host`, timed from `start`.
const wiring = `
// ---- RolledDice (machi-koro-2/src/client/Dice.tsx) as plain DOM ----
const faces = ['front', 'back', 'right', 'left', 'top', 'bottom'];
const pipHtml = (face) => pips[face].map((pip) => \`<i style="grid-area:\${Math.floor(pip / 3) + 1} / \${pip % 3 + 1}"></i>\`).join('');
function dieHtml(face) {
  return '<span class="die-cube" aria-hidden="true">'
    + ['die-inner', ''].flatMap((layer) => faces.map((name) => \`<span class="die-core \${layer} die-\${name}"></span>\`)).join('')
    + dieFaces(face).map((number, i) => \`<span class="die-side die-\${faces[i]}">\${pipHtml(number)}</span>\`).join('')
    + '</span>';
}
// dice: [{ face, base, pip, dim }]. Returns the flight element; it removes itself after the fade.
function throwDice(host, { dice, seed, duration, rest, fade = 600, margin = 32, label = '' }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, start = performance.now();
  const element = document.createElement('div');
  element.className = 'dice-flight'; element.setAttribute('role', 'img'); element.setAttribute('aria-label', label);
  element.innerHTML = dice.map(() => '<span class="die-shadow"></span>').join('') + dice.map((d) => \`<span class="flying-die" data-face="\${d.face}" data-solid\${d.dim ? ' data-dim' : ''} style="--die-base:\${d.base};--die-pip:\${d.pip}"><canvas class="die-canvas" aria-hidden="true"></canvas>\${dieHtml(d.face)}<span class="die-flat">\${pipHtml(d.face)}</span></span>\`).join('');
  host.append(element);
  const age = () => performance.now() - start;
  let animations = [], frame = 0, gone = false;
  const settle = setTimeout(() => { element.dataset.settled = ''; }, reduce ? 0 : duration);
  function paint() {
    const scale = Math.min(devicePixelRatio || 1, 3);
    for (const piece of element.querySelectorAll('.flying-die')) {
      const cube = piece.querySelector('.die-cube'), canvas = piece.querySelector('canvas');
      if (!cube || !canvas) return;
      const pixels = Math.round(piece.offsetWidth * DIE_CANVAS_SCALE * scale);
      if (pixels && canvas.width !== pixels) canvas.width = canvas.height = pixels;
      const style = getComputedStyle(cube);
      if (!drawDie(canvas, style.transform, dieFaces(Number(piece.dataset.face)), style.getPropertyValue('--die-base'), style.getPropertyValue('--die-pip'))) {
        for (const p of element.querySelectorAll('.flying-die')) delete p.dataset.solid;
        return;
      }
    }
  }
  function follow() {
    if (gone) return;
    paint();
    if (!reduce && age() < duration + 200) frame = requestAnimationFrame(follow);
  }
  function place() {
    animations.forEach((animation) => animation.cancel());
    const elapsed = age();
    const { width, height } = element.getBoundingClientRect();
    const shadows = element.querySelectorAll('.die-shadow');
    animations = Array.from(element.querySelectorAll('.flying-die')).flatMap((piece, index) => {
      const random = seeded(seed + index * 719);
      const { travel, spin, shadow } = throwFrames(Math.max(0, width - piece.offsetWidth - margin * 2),
        Math.max(0, height - piece.offsetHeight - margin * 2), piece.offsetWidth, random);
      const last = travel.at(-1).transform;
      const movement = piece.animate(reduce ? [{ transform: last }, { transform: last }] : travel, { duration, fill: 'both' });
      movement.currentTime = Math.min(elapsed, duration);
      const cube = piece.querySelector('.die-cube');
      const rotation = cube.animate(spin, { duration, fill: 'both' });
      rotation.currentTime = reduce ? duration : Math.min(elapsed, duration);
      const fadeOut = piece.animate([{ opacity: 1 }, { opacity: 0 }], { delay: duration + rest, duration: fade, fill: 'forwards' });
      fadeOut.currentTime = elapsed;
      const cast = shadows[index];
      if (!cast) return [movement, rotation, fadeOut];
      const resting = shadow.at(-1);
      const ground = cast.animate(reduce ? [resting, resting] : shadow, { duration, fill: 'both' });
      ground.currentTime = Math.min(elapsed, duration);
      const groundFade = cast.animate([{ opacity: resting.opacity }, { opacity: 0 }], { delay: duration + rest, duration: fade, fill: 'forwards' });
      groundFade.currentTime = elapsed;
      return [movement, rotation, fadeOut, ground, groundFade];
    });
    paint();
  }
  const observer = new ResizeObserver(place);
  observer.observe(element);
  place();
  follow();
  const remove = () => { gone = true; observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(settle); animations.forEach((a) => a.cancel()); element.remove(); };
  setTimeout(remove, (reduce ? 0 : duration) + rest + fade);
  element.cleanup = remove;
  return element;
}
window.MADie = { throwDice, dieFaces, seeded, throwFrames };`;

const text = `// GENERATED by tools/port-die.mjs from the Machi Koro 2 client. Do not edit; rerun the script.\n(() => {\n${copied}\n${wiring}\n})();\n`;
if (check) {
  const same = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text;
  console.log(same ? 'public/die.js matches the Machi Koro source' : 'public/die.js differs from the Machi Koro source');
  process.exitCode = same ? 0 : 1;
} else {
  fs.writeFileSync(out, text);
  console.log('wrote', out);
}
