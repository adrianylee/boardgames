/* Copies the shared board3 art (apprentice SVGs and building models) from the prototypes into public/art.
   The prototypes folder is the art's source; public/art is the copy the Worker serves.
   Usage: node tools/sync-art.mjs */
import fs from 'node:fs';

const from = new URL('../prototypes/board3/shared/', import.meta.url);
const to = new URL('../public/art/', import.meta.url);
fs.mkdirSync(to, { recursive: true });
for (const file of ['apprentices.js', 'buildings3d.js']) {
  const text = fs.readFileSync(new URL(file, from), 'utf8').replace(/\r\n/g, '\n');
  fs.writeFileSync(new URL(file, to), text);
  console.log(`public/art/${file}  ${(text.length / 1024).toFixed(1)} KB`);
}
