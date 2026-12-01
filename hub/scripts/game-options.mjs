// Copies each lobby game's settings from <game>/party.json into hub/public/games.json ("options" and "cosmetics"),
// after checking them against the schema the hub lobby understands. Rerun after a game changes its party.json:
//   node scripts/game-options.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hub = path.resolve(import.meta.dirname, ".."), root = path.resolve(hub, "..");
const file = path.join(hub, "public/games.json");
const TYPES = ["toggle", "choice", "number"];

// A game's declared settings, checked; null when the game has no party.json.
export function partySettings(id) {
  const f = path.join(root, id, "party.json");
  if (!fs.existsSync(f)) return null;
  const spec = JSON.parse(fs.readFileSync(f, "utf8")), problems = [];
  const check = (list, where, cosmetic) => {
    const keys = new Set();
    for (const o of list ?? []) {
      const at = `${id} ${where}.${o.key}`;
      if (!/^[a-zA-Z][\w-]*$/.test(o.key ?? "")) problems.push(`${at}: key must be a word`);
      if (keys.has(o.key)) problems.push(`${at}: duplicate key`);
      keys.add(o.key);
      if (!o.label) problems.push(`${at}: needs a label`);
      if (!TYPES.includes(o.type) || (cosmetic && o.type !== "choice")) problems.push(`${at}: type must be ${cosmetic ? "choice" : TYPES.join(", ")}`);
      if (o.type === "choice" && !(o.choices?.length && o.choices.every((c) => c.value !== undefined && c.label))) problems.push(`${at}: choices need value and label`);
      if (!cosmetic && o.type === "choice" && !o.choices?.some((c) => c.value === o.default)) problems.push(`${at}: default must be one of its choices`);
      if (o.type === "toggle" && typeof o.default !== "boolean") problems.push(`${at}: a toggle's default is true or false`);
      if (o.type === "number" && !(Number.isFinite(o.default) && o.default >= (o.min ?? -Infinity) && o.default <= (o.max ?? Infinity))) problems.push(`${at}: number default must be within min and max`);
      if (o.when && !(list.some((x) => x.key === Object.keys(o.when)[0]))) problems.push(`${at}: "when" names an unknown option`);
      for (const r of [o, ...(o.choices ?? [])]) for (const k of ["minPlayers", "maxPlayers"]) if (r[k] !== undefined && !(Number.isInteger(r[k]) && r[k] >= 1)) problems.push(`${at}: ${k} must be a whole number of players`);
    }
  };
  check(spec.options, "options", false);
  check(spec.cosmetics, "cosmetics", true);
  // "example": a known-legal non-default combination the end-to-end test uses when flipping every option would not be.
  for (const [k, v] of Object.entries(spec.example ?? {})) { const o = spec.options?.find((x) => x.key === k); if (!o || (o.type === "choice" ? !o.choices.some((c) => c.value === v) : o.type === "toggle" ? typeof v !== "boolean" : !Number.isFinite(v))) problems.push(`${id} example.${k}: not a valid value of an option`); }
  if (problems.length) throw Error(problems.join("\n"));
  if (spec.setup !== undefined && typeof spec.setup !== "boolean") throw Error(`${id}: "setup" is true (the table still has its own setup screen) or false (everything is set in the hub)`);
  return { options: spec.options ?? [], cosmetics: spec.cosmetics ?? [], setup: spec.setup, example: spec.example };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let text = fs.readFileSync(file, "utf8");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  for (const g of JSON.parse(text).filter((x) => x.party)) {
    const spec = partySettings(g.id);
    // An entry runs to the next game's own "id" line (boards carry "id" fields too, inside their line).
    const start = text.indexOf(`"id": "${g.id}",`), next = text.slice(start + 5).search(/\n\s{4}"id": "/), stop = next < 0 ? text.length : start + 5 + next;
    let entry = text.slice(start, stop).replace(/\r?\n\s*"options": \[.*\],/, "").replace(/\r?\n\s*"cosmetics": \[.*\],/, "");
    // A party.json with "setup": false brings all of the game's setup into the hub, so its table starts by itself.
    if (spec?.setup === false) entry = entry.replace(/\r?\n\s*"setup": true,/, "");
    if (spec) {
      const at = entry.indexOf('"party": true,'), indent = entry.slice(entry.lastIndexOf("\n", at) + 1, at);
      const lines = [spec.options.length && `"options": ${JSON.stringify(spec.options)},`, spec.cosmetics.length && `"cosmetics": ${JSON.stringify(spec.cosmetics)},`].filter(Boolean);
      entry = entry.replace('"party": true,', `"party": true,${lines.map((l) => `${eol}${indent}${l}`).join("")}`);
    }
    text = text.slice(0, start) + entry + text.slice(stop);
  }
  JSON.parse(text);
  fs.writeFileSync(file, text);
  console.log("game settings written");
}
