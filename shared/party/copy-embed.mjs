// Copies shared/party/embed.js into every lobby game as public/party-embed.js and makes sure each game's embed tag
// names the game (data-game, which the embed needs to send a direct visitor to that game's page on the hub).
//   node shared/party/copy-embed.mjs
// Run it after every change to embed.js; hub/test/enrolled.test.js fails until the copies match. Safe to rerun.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const games = JSON.parse(fs.readFileSync(path.join(root, "hub/public/games.json"), "utf8")).filter((g) => g.party);
const embed = fs.readFileSync(path.join(root, "shared/party/embed.js"));
let copied = 0, tagged = 0;
for (const g of games) {
  const target = path.join(root, g.id, "public/party-embed.js");
  if (!fs.existsSync(target) || !fs.readFileSync(target).equals(embed)) { fs.writeFileSync(target, embed); copied++; }
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith(".html") ? [path.join(dir, e.name)] : []));
  for (const file of [path.join(root, g.id, "index.html"), ...walk(path.join(root, g.id, "public"))].filter((f) => fs.existsSync(f))) {
    const html = fs.readFileSync(file, "utf8");
    // After data-app: the Vite plugin and Last Call's build find the tag by src followed at once by data-app.
    const next = html.replace(/<script src="\/party-embed\.js"[^>]*>/g, (tag) => (/\bdata-game=/.test(tag) ? tag : tag.replace(/data-app="[^"]*"/, (app) => `${app} data-game="${g.id}"`)));
    if (next !== html) { fs.writeFileSync(file, next); tagged++; }
  }
}
console.log(`${games.length} games: ${copied} embed copies updated, ${tagged} tags given data-game`);
