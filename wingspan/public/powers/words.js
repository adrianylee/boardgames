// Shared wording for group card text, so every power reads in the same voice as rules.js.
const FOODS = { w: "insect", s: "seed", f: "fish", b: "berry", m: "mouse", n: "nectar", "*": "any food" };
const NESTS = { c: "cup", v: "cavity", g: "ground", p: "platform", "*": "any", "-": "no" };
const HABS = { f: "Woodland", g: "Meadow", w: "Wetland", forest: "Woodland", grassland: "Meadow", wetland: "Wetland" };
// [insect], rendered as an icon by the client. A list reads "[insect] or [berry]".
export const F = (k) => (FOODS[k] ? `[${FOODS[k]}]` : "");
export const Fs = (ks = "") => { const l = [...ks].map(F); return l.length < 3 ? l.join(" or ") : `${l.slice(0, -1).join(", ")} or ${l.at(-1)}`; };
export const N = (k) => NESTS[k] ?? "";
export const H = (k) => HABS[k] ?? "";
export const cards = (n) => `${n} card${+n === 1 ? "" : "s"}`;
export const eggs = (n) => `${n} egg${+n === 1 ? "" : "s"}`;
