// Rebuilds public/birds.js from the wingsearch card list (https://github.com/navarog/wingsearch,
// src/assets/data/master.json). Only Core, European and Oceania cards are used, and only species
// already in the deck: stats, habitats, food, nest, regions and powers come from the card; art
// style and colours are kept from the current deck.
//   node scripts/build-birds.mjs path/to/master.json
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const OUT = fileURLToPath(new URL("../public/birds.js", import.meta.url));
const SET = { core: "b", european: "e", oceania: "o" };
const FOODS = { Invertebrate: "w", Seed: "s", Fish: "f", Fruit: "b", Rodent: "m", Nectar: "n", "Wild (food)": "*" };
const ICON = { invertebrate: "w", seed: "s", fish: "f", fruit: "b", rodent: "m", nectar: "n", wild: "*", die: "*" };
const NEST = { bowl: "c", cavity: "v", ground: "g", platform: "p", wild: "*", none: "-", star: "*" };
const HABI = { forest: "f", grassland: "g", wetland: "w" };
const REGIONS = [["North America", "N"], ["Central America", "C"], ["South America", "S"], ["Europe", "E"], ["Asia", "A"], ["Africa", "F"], ["Oceania", "O"]];
const COLOR = { brown: "", white: "W", pink: "P", teal: "T", yellow: "Y" };

const ic = (s) => ICON[s] ?? (() => { throw Error(`unknown food icon ${s}`); })();
const foods = (...xs) => xs.map(ic).join("");
// Card text -> power code. The first matching rule wins; an unmatched card stops the build.
const RULES = [
  [/^Roll all dice not in birdfeeder\. If any are \[(\w+)\], cache 1 \[\w+\] from the supply on this bird\.$/, (f) => `huntDie:${ic(f)}`],
  [/^Roll all dice not in birdfeeder\. If any are a \[(\w+)\], gain that many/, (f) => `huntDieAll:${ic(f)}`],
  [/^Look at a \[card\] from the deck\. If less than (\d+)cm, tuck it/, (cm) => `huntCard:${cm}`],
  [/^Look at a \[card\] from the deck\. If its wingspan is over (\d+)cm, tuck it behind this bird and cache 1 \[(\w+)\]/, (cm, f) => `huntBig:${cm}:${ic(f)}`],
  [/^Tuck 1 \[card\] from your hand behind this bird\. If you do, draw 1 \[card\]\.$/, () => "tuckDraw"],
  [/^Tuck 1 \[card\] from your hand behind this bird\. If you do, you may also lay 1 \[egg\] on this bird\.$/, () => "tuckEgg"],
  [/^Tuck 1 \[card\] from your hand behind this bird\. If you do, gain 1 \[(\w+)\] from the supply\.$/, (f) => `tuckFood:${ic(f)}`],
  [/^Tuck 1 \[card\] from your hand behind this bird\. If you do, all players gain 1 \[(\w+)\]/, (f) => `tuckAllGain:${ic(f)}`],
  [/^Tuck 1 \[card\] from your hand behind this bird\. If you do, lay up to 2 \[egg\] on this bird\. All other players may lay 1/, () => "tuckMiner"],
  [/^Tuck up to (\d+) \[card\] from your hand behind this bird\. If you tuck at least 1 \[card\], gain 1 \[(\w+)\]/, (n, f) => `tuckUpTo:${n}:${ic(f)}`],
  [/^Choose 1-(\d+) birds in this habitat\. Tuck 1 \[card\] from your hand behind each\.$/, (n) => `tuckRow:${n}`],
  [/^Choose 1-(\d+) birds in your \[(\w+)\]\. Tuck 1 \[card\] from your hand behind each\. If you tuck at least 1 card, draw 1/, (n, h) => `tuckRow:${n}:${HABI[h]}:1`],
  [/^Discard 1 \[(\w+)\] to tuck (\d+) \[card\] from the deck/, (f, n) => `payTuck:${ic(f)}:${n}`],
  [/^Draw (\d+) \[card\]\. If you do, discard (\d+) \[card\] from your hand at the end of your turn\.$/, (n, m) => `drawDiscard:${n}:${m}`],
  [/^Gain 1 \[(\w+)\] from the birdfeeder, if available\. You may cache it on this bird\.$/, (f) => `feederCache:${ic(f)}`],
  [/^Gain 1 \[(\w+)\] or \[(\w+)\] from the birdfeeder, if available\.$/, (a, b) => `feeder:${foods(a, b)}`],
  [/^Gain 1 \[(\w+)\] from the birdfeeder, if there is one\.$/, (f) => `feeder:${ic(f)}`],
  [/^Discard 1 \[egg\] from any of your other birds to gain (\d+) \[wild\]/, (n) => `eggFood:${n}`],
  [/^If this bird is to the right of all other birds in its habitat, move it/, () => "move"],
  [/^All players draw 1 \[card\] from the deck\.$/, () => "allDraw"],
  [/^All players gain 1 \[(\w+)\] from the supply\.$/, (f) => `allGain:${ic(f)}`],
  [/^Steal 1 \[(\w+)\] from another player's supply and cache it on this bird/, (f) => `steal:${ic(f)}:cache`],
  [/^Steal 1 \[(\w+)\] from another player's supply and add it to your own supply/, (f) => `steal:${ic(f)}:keep`],
  [/^All players lay 1 \[egg\] on any 1 \[(\w+)\] bird\. You may lay 1 \[egg\] on 1 additional/, (n) => `allLay:${NEST[n]}`],
  [/^Lay 1 \[egg\] on this bird\.$/, () => "layThis"],
  [/^Lay 1 \[egg\] on any bird\.$/, () => "layAny"],
  [/^Lay 1 \[egg\] on an adjacent bird\.$/, () => "layAdjacent"],
  [/^Player\(s\) with the fewest birds in their \[(\w+)\] draw 1/, (h) => `fewest:${HABI[h]}`],
  [/^Repeat a brown power on another bird in this habitat\.$/, () => "repeat"],
  [/^Repeat 1 \[predator\] power in this habitat\.$/, () => "repeatHunt"],
  [/^Reset the birdfeeder\. If you do, gain 1 \[(\w+)\] from the birdfeeder after resetting\.$/, (f) => `resetGain:${ic(f)}`],
  [/^Reset the birdfeeder\. If you do, gain 1 \[(\w+)\] or 1 \[(\w+)\] from the birdfeeder/, (a, b) => `resetGain:${foods(a, b)}`],
  [/^Reset the birdfeeder\. If you do, gain 1 \[(\w+)\], \[(\w+)\], or \[(\w+)\], if there is one\.$/, (a, b, c) => `resetGain:${foods(a, b, c)}`],
  [/^Reset the birdfeeder\. Cache 1 \[(\w+)\] or \[(\w+)\] from the birdfeeder/, (a, b) => `resetCache:${foods(a, b)}`],
  [/^Gain 1 \[(\w+)\] from the supply\.$/, (f) => `gain:${ic(f)}:1`],
  [/^Gain (\d+) \[(\w+)\] from the supply\.$/, (n, f) => `gain:${ic(f)}:${n}`],
  [/^Cache 1 \[(\w+)\] from the supply on this bird\.$/, (f) => `cache:${ic(f)}`],
  [/^Each player gains 1 \[die\] from the birdfeeder, starting with the player of your choice\.$/, () => "eachFeeder"],
  [/^Discard 1 \[egg\] to draw (\d+) \[card\]\.$/, (n) => `eggDraw:${n}`],
  [/^Trade 1 \[wild\] for any other type from the supply\.$/, () => "tradeFood"],
  [/^Draw (\d+) \[card\]\.$/, (n) => `draw:${n}`],
  [/^From the supply, gain 1 food of a type you already gained this turn\.$/, () => "sameFood"],
  [/^Discard all remaining face-up \[card\] and refill the tray\. If you do, draw 1 of the new/, () => "refreshTray"],
  [/^Draw 1 \[card\] for each empty card slot in this row\. At the end of your turn, keep 1/, () => "emptyDraw"],
  [/^Discard 1 \[(\w+)\] from your supply\. If you do, play another bird in your \[(\w+)\]/, (f, h) => `discardPlay:${ic(f)}:${HABI[h]}`],
  [/^Discard 1 \[nectar\] to the “spent nectar” space for your \[(\w+)\]\. If you do, gain (\d+) \[die\]/, (h, n) => `nectarFeeder:${HABI[h]}:${n}`],
  [/^Choose 1 other player\. They reset the birdfeeder and gain a \[(\w+)\], if there is one\. You tuck (\d+)/, (f, n) => `galah:${ic(f)}:${n}`],
  [/^Tuck the smallest bird in the tray behind this bird\.$/, () => "smallestTray"],
  [/^Copy a brown power on one bird in the \[(\w+)\] of the player to your (left|right)\.$/, (h, side) => `copy:${side[0].toUpperCase()}:${HABI[h]}`],
  [/^Gain all \[(\w+)\] that are in the birdfeeder\. Keep half/, (f) => `emu:${ic(f)}`],
  [/^Choose 1 other player\. They lay 1 \[egg\]; you draw (\d+)/, (n) => `brolga:${n}`],
  [/^Draw and discard (\d+) \[card\] from the deck\. For each \[(\w+)\] in their food costs, cache 1/, (n, f) => `penguin:${n}:${ic(f)}`],
  [/^If the player to your (left or right|left|right) has an? \[(\w+)\] in their personal supply, gain 1/, (side, f) => `neighbor:${side === "left or right" ? "LR" : side[0].toUpperCase()}:${ic(f)}:gain`],
  [/^If the player to your (left|right) has a \[(\w+)\] in their personal supply, tuck a \[card\]/, (side, f) => `neighbor:${side[0].toUpperCase()}:${ic(f)}:tuck`],
  [/^Choose 1 other player\. You both gain 1 \[(\w+)\]/, (f) => `bothGain:${ic(f)}`],
  [/^Choose a food type\. All players gain 1 of that food/, () => "allChoose"],
  [/^Draw 1 face-up \[card\] from the tray with a \[(\w+)\] or \[star\] nest\. You may reset or refill the tray/, (n) => `trayNest:${NEST[n]}`],
  // pink
  [/^When another player plays a bird in their \[(\w+)\], gain 1 \[(\w+)\] from the supply\.$/, (h, f) => `pPlay:${HABI[h]}:${ic(f)}`],
  [/^When another player plays a bird in their \[(\w+)\], tuck 1 \[card\] from your hand/, (h) => `pPlayTuck:${HABI[h]}`],
  [/^When another player's \[predator\] succeeds, gain 1 \[die\] from the birdfeeder\.$/, () => "pHunt"],
  [/^When another player takes the “lay eggs” action, lay 1 \[egg\] on a bird with a \[(\w+)\] nest\.$/, (n) => `pLay:${NEST[n]}:any`],
  [/^When another player takes the “lay eggs” action, lay 1 \[egg\] on another bird with a \[(\w+)\] nest\.$/, (n) => `pLay:${NEST[n]}:other`],
  [/^When another player takes the “lay eggs” action, this bird lays 1 \[egg\] on another bird with a \[(\w+)\] or \[(\w+)\] nest\.$/, (a, b) => `pLay:${NEST[a]}${NEST[b]}:other`],
  [/^When another player takes the “gain food” action, if they gain any number of \[(\w+)\], cache 1/, (f) => `pFoodCache:${ic(f)}`],
  [/^When another player takes the “gain food” action, gain 1 \[(\w+)\], \[(\w+)\], or \[(\w+)\] from the birdfeeder/, (a, b, c) => `pFoodFeeder:${foods(a, b, c)}`],
  [/^When another player tucks a \[card\] for any reason, tuck 1 \[card\] from the deck/, () => "pTuck"],
  // teal
  [/^Discard up to (\d+) \[(\w+)\] from your supply\. For each, tuck 1 \[card\]/, (n, f) => `rDiscardTuck:${ic(f)}:${n}`],
  [/^If you used all 4 types of actions this round, play another bird\./, () => "rAllActions"],
  [/^Choose 1 other player\. For each action cube on their \[(\w+)\], cache 1 \[wild\]/, (h) => `rMagpie:${HABI[h]}`],
  // yellow
  [/^Cache up to (\d+) \[(\w+)\] from your supply on this bird\.$/, (n, f) => `gCache:${ic(f)}:${n}`],
  [/^Lay 1 \[egg\] on each of your birds with a \[(\w+)\] nest, including this one\.$/, (n) => `gLayNest:${NEST[n]}`],
  [/^Draw (\d+) bonus cards, keep (\d+), and discard the other/, (n, k) => `gBonus:${n}:${k}`],
  [/^Discard 1 \[egg\] from each bird in this row and column that has an \[egg\] on it, excluding this bird\. For each discarded \[egg\], cache (\d+) \[(\w+)\]/, (n, f) => `gMagpie:${ic(f)}:${n}`],
  [/^Lay 1 \[egg\] on each of your birds with a wingspan over (\d+)cm, including this one\.$/, (cm) => `gLayBig:${cm}`],
  // white
  [/^Play an additional bird in your \[(\w+)\]\. Pay its normal cost\.$/, (h) => `wPlay:${HABI[h]}`],
  [/^Play an additional bird in this bird's habitat\. Pay its normal cost\.$/, () => "wPlay:here"],
  [/^Draw (\d+) new bonus cards and keep (\d+)\.$/, (n, k) => `wBonus:${n}:${k}`],
  [/^Gain all \[(\w+)\] that are in the birdfeeder\.$/, (f) => `wFeederAll:${ic(f)}`],
  [/^Lay 1 \[egg\] on each of your birds with a \[(\w+)\] nest\.$/, (n) => `wLayNest:${NEST[n]}`],
  [/^For each \[(\w+)\] in this bird's cost, you may pay 1 \[card\] from your hand instead/, (f) => `wCardPay:${ic(f)}`],
  [/^Place this bird sideways, so that it covers 2 \[(\w+)\] spaces/, () => "wSideways"],
  [/^Instead of paying any costs, you may play this bird on top of another bird/, () => "wOnTop"],
  [/^Discard a bird from your \[(\w+)\] and put this bird in its place \(do not pay an egg cost\)\. If you do, lay (\d+) \[egg\] on this bird and gain (\d+) \[(\w+)\]/, (h, e, n, f) => `wReplace:${HABI[h]}:${e}:${n}:${ic(f)}`],
  [/^Draw 1 bonus card\. You may discard any number of \[wild\] to draw that many additional bonus cards\. Keep 1/, () => "wKea"],
  [/^Discard a bonus card\. If you do, draw (\d+) bonus cards, keep (\d+)/, (n, k) => `wSwapBonus:${n}:${k}`],
  [/^Gain 1 \[(\w+)\] from the supply for each bird with a wingspan less than (\d+)cm in your \[(\w+)\]\.$/, (f, cm, h) => `wSmallGain:${ic(f)}:${cm}:${HABI[h]}`],
  [/^Reset the birdfeeder, then, for each type of food in the birdfeeder, gain 1 of that type\.$/, () => "wLapwing"],
  [/^Tuck 1 \[card\] from the deck behind each bird in this habitat, including this bird\.$/, () => "wTuckRow"],
];
const WHITE_DRAW = /^Draw (\d+) \[card\]\.$/;

export function powerCode(card) {
  const text = (card["Power text"] ?? "").trim();
  if (!text) return "";
  const prefix = COLOR[card.Color] ?? (() => { throw Error(`${card["Common name"]}: colour ${card.Color}`); })();
  if (card.Color === "white" && WHITE_DRAW.test(text)) return `W:draw:${text.match(WHITE_DRAW)[1]}`;
  if (card.Color === "white" && /^Gain (\d+) \[(\w+)\] from the supply\.$/.test(text)) { const [, n, f] = text.match(/^Gain (\d+) \[(\w+)\] from the supply\.$/); return `W:gain:${ic(f)}:${n}`; }
  for (const [rx, fn] of RULES) { const m = text.match(rx); if (m) { const code = fn(...m.slice(1)); return prefix ? `${prefix}:${code}` : code; } }
  throw Error(`${card["Common name"]}: no rule for "${text}"`);
}

const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
function main([masterPath]) {
  if (!masterPath) throw Error("usage: node scripts/build-birds.mjs path/to/master.json");
  const cards = JSON.parse(readFileSync(masterPath, "utf8")).filter((c) => SET[c.Set]);
  const byName = new Map(cards.map((c) => [norm(c["Common name"]), c]));
  const bySci = new Map(cards.map((c) => [norm(c["Scientific name"]), c]));
  const src = readFileSync(OUT, "utf8");
  const rows = [...src.matchAll(/^([^|\n`]+)\|([^|\n]+)\|.*\|([a-z]+)\|(#[0-9a-f]{3,6} #[0-9a-f]{3,6} #[0-9a-f]{3,6})$/gim)].map((m) => ({ name: m[1], latin: m[2], art: m[3], cols: m[4] }));
  const out = { b: [], e: [], o: [] }, dropped = [];
  for (const r of rows) {
    const c = byName.get(norm(r.name)) ?? bySci.get(norm(r.latin));
    if (!c) { dropped.push(r.name); continue; }
    const hab = [c.Forest && "f", c.Grassland && "g", c.Wetland && "w"].filter(Boolean).join("");
    const cost = Object.entries(FOODS).flatMap(([k, v]) => Array(c[k] ?? 0).fill(v));
    const name = norm(c["Common name"]) === norm(r.name) ? r.name : c["Common name"];
    const flags = (c.Predator ? "h" : "") + (c.Flocking ? "k" : "");
    out[SET[c.Set]].push([name, c["Scientific name"], hab, c["/ (food cost)"] ? cost.join("/") : cost.join(""), c["Victory points"], NEST[c["Nest type"]], c["Egg limit"],
      c.Wingspan, powerCode(c), REGIONS.filter(([k]) => c[k]).map(([, v]) => v).join(""), flags, r.art, r.cols].join("|"));
  }
  const body = src.replace(/^const (BASE|EUROPE|OCEANIA) = `[\s\S]*?`;$/gm, (_, k) => `const ${k} = \`\n${out[{ BASE: "b", EUROPE: "e", OCEANIA: "o" }[k]].join("\n")}\n\`;`);
  writeFileSync(OUT, body);
  console.log(`kept ${rows.length - dropped.length} birds (core ${out.b.length}, europe ${out.e.length}, oceania ${out.o.length}); dropped ${dropped.length}: ${dropped.join(", ")}`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
