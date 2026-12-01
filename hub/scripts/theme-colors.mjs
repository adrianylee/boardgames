// Writes each lobby game's "theme" into hub/public/games.json: the colour the in-game banner takes. It is the game's
// own <meta name="theme-color">, or, for a game without one, the first colour of its card background ("bg").
// Rerun after a game changes its theme colour:   node scripts/theme-colors.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hub = path.resolve(import.meta.dirname, ".."), root = path.resolve(hub, "..");
const file = path.join(hub, "public/games.json");

export function themeOf(game) {
  const page = ["public/index.html", "index.html"].map((f) => path.join(root, game.id, f)).find((f) => fs.existsSync(f));
  const meta = page && fs.readFileSync(page, "utf8").match(/<meta[^>]*name="theme-color"[^>]*>/i)?.[0].match(/content="(#[0-9a-f]{6})"/i)?.[1];
  return (meta ?? String(game.bg).match(/#[0-9a-f]{6}/i)?.[0] ?? null)?.toLowerCase() ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let text = fs.readFileSync(file, "utf8");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  for (const g of JSON.parse(text).filter((x) => x.party)) {
    const theme = themeOf(g);
    if (!theme) throw Error(`${g.id}: no theme-color and no hex colour in bg`);
    // An entry runs to the next game's own "id" line (boards carry "id" fields too, inside their line).
    const start = text.indexOf(`"id": "${g.id}",`), next = text.slice(start + 5).search(/\n\s{4}"id": "/), stop = next < 0 ? text.length : start + 5 + next;
    const entry = text.slice(start, stop);
    const replaced = entry.match(/"theme": "#[0-9a-f]{6}",/i)
      ? entry.replace(/"theme": "#[0-9a-f]{6}",/i, `"theme": "${theme}",`)
      : entry.replace(/(\r?\n(\s*)"bg": [^\r\n]*,)/, (m, line, indent) => `${line}${eol}${indent}"theme": "${theme}",`);
    if (replaced === entry && !entry.includes(`"theme": "${theme}"`)) throw Error(`${g.id}: could not place the theme next to "bg"`);
    text = text.slice(0, start) + replaced + text.slice(stop);
  }
  JSON.parse(text);
  fs.writeFileSync(file, text);
  console.log("themes written");
}
