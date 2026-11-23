// Shared client state and small helpers. `T` holds the latest server frames and the local UI state;
// every module reads it, and only app.js replaces the frames.
import { COL, TCOL, hudScale, hudLeft, hudTop, reduced } from "./scene.js";

export const T = {
  S: null,        // latest state frame
  G: null,        // S.game
  B: null,        // latest board frame { game, board, rules }
  geo: null,      // board frame geometry shaped for the scene
  me: -1,
  hold: [],       // per seat: cards still in flight toward that seat, { item | "?": n }
  rolling: false, // a throw is in the air (server says so, or the local replay has not landed)
  syncHold: 0,    // > 0 while an animation owns the pieces (barbarian attack)
  ui: {},
  send: () => {},
  render: () => {},
};

export const $ = (q, r = document) => r.querySelector(q);
export const $$ = (q, r = document) => [...r.querySelectorAll(q)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const title = (s) => s.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).replace(/ Of /, " of ");
export const inkOn = (hex) => { const v = parseInt(hex.slice(1), 16); return ((v >> 16) * 299 + ((v >> 8) & 255) * 587 + (v & 255) * 114) / 1000 > 190 ? "#16324f" : "#fff"; };
export const RES = ["brick", "lumber", "wool", "grain", "ore"], COMM = ["paper", "cloth", "coin"];
export const isComm = (x) => COMM.includes(x);
export const items = () => [...RES, ...(T.G?.opts.ck ? COMM : [])];
export const bagSize = (b) => Object.values(b || {}).reduce((a, n) => a + n, 0);
export { COL, TCOL };

export const PATH = {
  brick: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M3 12h18M9 6v6M15 12v6"/>',
  lumber: '<ellipse cx="7" cy="12" rx="3" ry="5"/><path d="M7 7h10a3 5 0 0 1 0 10H7"/><circle cx="7" cy="12" r="1"/>',
  wool: '<path d="M7 16a4 4 0 0 1-.6-7.9A5 5 0 0 1 16 7.6a4 4 0 0 1 1 8.4z"/><path d="M9 16v4M15 16v4"/>',
  grain: '<path d="M12 21V7"/><path d="M12 10c-3 0-4-2-4-4 3 0 4 2 4 4zM12 10c3 0 4-2 4-4-3 0-4 2-4 4zM12 15c-3 0-4-2-4-4 3 0 4 2 4 4zM12 15c3 0 4-2 4-4-3 0-4 2-4 4zM12 7c0-2 0-3 0-4"/>',
  ore: '<path d="M3 18l4-9 5 2 3-5 6 12z"/><path d="M7 9l2 9M12 11l3 7M15 6l1 5"/>',
  paper: '<path d="M8 4h11v13a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2v-2h4z"/><path d="M8 4a2 2 0 0 0-2 2v10M11 9h5M11 13h5"/>',
  cloth: '<rect x="6" y="3" width="12" height="3" rx="1"/><rect x="6" y="18" width="12" height="3" rx="1"/><path d="M8.5 6v12M15.5 6v12M8.5 9l7 3M8.5 13l7 3"/>',
  coin: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/>',
  road: '<path d="M4 17L20 7"/><path d="M3 13.5l14-8.7M7 19.2l14-8.7"/>',
  ship: '<path d="M3 15h18l-3 4.5H6z"/><path d="M12 3v12M12 4.5l6 8h-6"/>',
  settlement: '<path d="M5 20v-9l7-6 7 6v9z"/><path d="M10 20v-5h4v5"/>',
  city: '<path d="M3 20v-8l5-4 5 4v8zM13 20V7h7v13zM3 20h17M16.5 7V3.5"/>',
  wall: '<path d="M3 20V8h3v3h3V8h3v3h3V8h3v3h3V8v12z"/>',
  knight: '<path d="M6 20v-8a6 6 0 0 1 12 0v8z"/><path d="M6 13.5h12M12 13.5v4"/>',
  activate: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 3 3 3 0-3-1-5 0-8z"/>',
  promote: '<path d="M6 13l6-6 6 6M6 19l6-6 6 6"/>',
  improve: '<path d="M4 20h16M6 20V10l6-5 6 5v10"/><path d="M12 17v-6M9.5 13.5L12 11l2.5 2.5"/>',
  dev: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  cards: '<rect x="4" y="7" width="11" height="14" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4"/>',
  shield: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>',
  sword: '<path d="M14.5 3.5H20.5V9.5L9 21l-6-6z"/><path d="M5 13l6 6"/>',
  science: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>',
  trade: '<path d="M12 4v16M6 20h12M5 8h14"/><path d="M5 8l-3 6a3 3 0 0 0 6 0zM19 8l-3 6a3 3 0 0 0 6 0z"/>',
  politics: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="12" cy="12" r="1.2"/>',
  longship: '<path d="M2 14h20l-3 5H5z"/><path d="M12 3v11M7 5h10v7H7z"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18"/>',
  swap: '<path d="M4 8h15l-3-3M20 16H5l3 3"/>',
  tower: '<path d="M7 21V9h10v12zM7 9V5h2v2h2V5h2v2h2V5h2v4"/>',
  army: '<path d="M14.5 3.5H20.5V9.5L9 21l-6-6z"/><path d="M5 13l6 6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  march: '<path d="M4 12h12M12 7l5 5-5 5"/><path d="M20 5v14"/>',
  sail: '<path d="M3 15h14l-2.5 4H5.5z"/><path d="M10 3v12M10 4.5l5 7h-5"/><path d="M18 9h4M20 7l2 2-2 2"/>',
  chase: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
  island: '<path d="M3 18c3-1 6-1 9 0s6 1 9 0"/><path d="M8 15c0-4 2-7 4-7s4 3 4 7"/><path d="M12 8V4M12 4l3 2"/>',
  merchant: '<circle cx="12" cy="6" r="3"/><path d="M6 21l2-9h8l2 9z"/>',
};
export const ic = (n, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24">${PATH[n] || ""}</svg>`;
export const mi = (item) => item === "?" ? '<span class="mi back"></span>' : `<span class="mi ${isComm(item) ? "comm" : ""}" style="--c:${COL[item]}">${ic(item)}</span>`;
/** A bag as a row of mini icons: { brick: 2 } shows two bricks. */
export const bagIcons = (b) => Object.entries(b || {}).flatMap(([k, n]) => Array(n).fill(mi(k))).join("") || "<em>nothing</em>";

export const P = (i) => T.G?.players[i] ?? T.S?.lobby.players[i];
export const color = (i) => P(i)?.color ?? "#8da2b8";
/** "You" for your own seat, else the player's name (escaped). */
export const nm = (i) => (i === T.me ? "You" : esc(P(i)?.name ?? "Someone"));
/** Verb agreement with nm(): v(i, "build", "builds"). */
export const v = (i, you, they) => (i === T.me ? you : they);

/* ---------- toasts, hint, floats ---------- */
export function toast(text, icon = "bell", col) {
  const box = $("#toasts"), last = box.lastElementChild;
  if (last && last.dataset.text === text) {
    const n = (+last.dataset.n || 1) + 1; last.dataset.n = n; last.querySelector("span").innerHTML = `${text} ×${n}`;
    last.style.animation = "none"; void last.offsetWidth; last.style.animation = ""; clearTimeout(last._t); last._t = setTimeout(() => last.remove(), 3100); return;
  }
  const el = document.createElement("div"); el.className = "toast"; if (col) el.style.setProperty("--pc", col);
  el.dataset.text = text; el.innerHTML = `<i>${ic(icon)}</i><span>${text}</span>`; box.appendChild(el);
  el._t = setTimeout(() => el.remove(), 3100);
  const all = box.children; if (all.length > 3) all[0].remove();
}
export function floatOn(seat, text) { const p = $(`#p-${seat}`); if (!p) return; const f = document.createElement("div"); f.className = "float"; f.textContent = text; p.appendChild(f); setTimeout(() => f.remove(), 1500); }
export function showHint(text, esc = false) { const h = $("#hint"); if (!text) { h.classList.remove("show"); h._t = null; return; } const html = text + (esc ? "<kbd>Esc</kbd>" : ""); if (h._t !== html) { h._t = html; h.innerHTML = html; } h.classList.add("show"); }
export const shake = (el) => { if (!el) return; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); };

/* ---------- display holds and flights ---------- */
export const held = (seat, item) => T.hold[seat]?.[item] || 0;
export function holdAdd(seat, item, n = 1) { if (seat == null || seat < 0) return; const h = (T.hold[seat] ??= {}); const k = seat === T.me ? item || "?" : "?"; h[k] = (h[k] || 0) + n; }
const holdTake = (seat, item) => { const h = T.hold[seat]; if (!h) return; const k = seat === T.me ? item || "?" : "?"; if (h[k]) h[k]--; };
/** Your count of one card, minus any still flying in. */
export const cnt = (item) => Math.max(0, (P(T.me)?.hand?.[item] ?? 0) - held(T.me, item));
/** A seat's hand size, minus cards still flying in. */
export const handDisp = (seat) => Math.max(0, (P(seat)?.cards ?? 0) - Object.values(T.hold[seat] || {}).reduce((a, b) => a + b, 0));

export function centerOf(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
export function targetFor(seat, item) { return (seat === T.me && item && item !== "?" && $("#h-" + item)) || $(`#p-${seat} .handct`) || $(`#p-${seat}`) || $("#hand"); }
/** A card chip flying from a screen point to an element. A null `item` flies face down. */
export function flyChip(from, toEl, item, { delay = 0, onArrive } = {}) {
  if (!toEl) { onArrive?.(); return Promise.resolve(); }
  const el = document.createElement("div");
  el.className = "fly" + (!item || item === "?" ? " back" : isComm(item) ? " comm" : "");
  if (item && item !== "?") { el.style.setProperty("--c", COL[item]); el.innerHTML = ic(item); }
  document.body.appendChild(el);
  const to = centerOf(toEl), s = hudScale;
  const dx = to.x - from.x, dy = to.y - from.y, lift = Math.min(140, 40 + Math.hypot(dx, dy) * 0.2);
  const kf = [
    { transform: `translate(${from.x - 15}px,${from.y - 19}px) scale(${0.5 * s})`, opacity: 0 },
    { transform: `translate(${from.x - 15 + dx * 0.15}px,${from.y - 19 + dy * 0.15 - lift * 0.6}px) scale(${1.15 * s})`, opacity: 1, offset: 0.2 },
    { transform: `translate(${from.x - 15 + dx * 0.6}px,${from.y - 19 + dy * 0.6 - lift}px) scale(${1 * s})`, opacity: 1, offset: 0.6 },
    { transform: `translate(${to.x - 15}px,${to.y - 19}px) scale(${0.7 * s})`, opacity: 0.9 },
  ];
  const a = el.animate(kf, { duration: reduced ? 1 : 880, delay, easing: "cubic-bezier(.45,.05,.35,1)", fill: "both" });
  return a.finished.then(() => {
    el.remove(); onArrive?.();
    const t = (toEl.id && document.getElementById(toEl.id)) || toEl; t.classList.remove("bump"); void t.offsetWidth; t.classList.add("bump"); T.render();
  });
}
/** A card flying into `seat`'s hand, releasing its display hold when it lands. */
export const flyIn = (seat, item, from, delay = 0) => flyChip(from, targetFor(seat, item), item, { delay, onArrive: () => holdTake(seat, item) });
export function flyCard(card, fromEl, toEl, { big = false, flip = false } = {}) {
  const el = document.createElement("div"); el.className = "flycard" + (big ? " big" : "");
  el.style.setProperty("--tc", card.dev ? "#7b4a8f" : TCOL[card.track] || "#7b4a8f");
  el.innerHTML = `${ic(card.dev ? "dev" : card.track)}<b>${esc(card.name)}</b><p>${esc(card.text || "")}</p>`;
  document.body.appendChild(el);
  const f = fromEl ? centerOf(fromEl) : { x: hudLeft + 720 * hudScale, y: hudTop + 380 * hudScale }, t = toEl ? centerOf(toEl) : null, s = hudScale;
  if (big || !t) {
    const c = { x: hudLeft + 720 * s, y: hudTop + 380 * s };
    return el.animate([
      { transform: `translate(${f.x - 31}px,${f.y - 43}px) scale(${s})`, opacity: 1 },
      { transform: `translate(${c.x - 31}px,${c.y - 43}px) scale(${2.4 * s}) rotate(-3deg)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${c.x - 31}px,${c.y - 43}px) scale(${2.4 * s}) rotate(0deg)`, opacity: 1, offset: 0.78 },
      { transform: `translate(${c.x - 31}px,${c.y - 120}px) scale(${2.6 * s})`, opacity: 0 },
    ], { duration: reduced ? 1 : 1900, easing: "cubic-bezier(.3,.7,.3,1)", fill: "both" }).finished.then(() => el.remove());
  }
  return el.animate([
    { transform: `translate(${f.x - 31}px,${f.y - 43}px) scale(${0.4 * s}) rotateY(${flip ? 180 : 0}deg)`, opacity: 0 },
    { transform: `translate(${(f.x + t.x) / 2 - 31}px,${Math.min(f.y, t.y) - 110}px) scale(${1.25 * s}) rotateY(0deg)`, opacity: 1, offset: 0.45 },
    { transform: `translate(${t.x - 31}px,${t.y - 43}px) scale(${0.55 * s})`, opacity: 0.4 },
  ], { duration: reduced ? 1 : 1100, easing: "cubic-bezier(.4,.1,.3,1)", fill: "both" }).finished.then(() => { el.remove(); T.render(); });
}

/* ---------- the animation queue ---------- */
let Q = [], running = false, gen = 0;
export const queueBusy = () => running || Q.length > 0;
export function enqueue(fn) { const g = gen; Q.push(() => (g === gen ? fn() : null)); pump(); }
async function pump() {
  if (running) return; running = true;
  while (Q.length) { const fn = Q.shift(); try { await fn(); } catch (e) { console.error(e); } }
  running = false;
  // Nothing is in flight any more, so any display hold left over is stale.
  T.hold = []; T.render();
}
export function resetQueue() { gen++; Q = []; running = false; T.hold = []; }

/* ---------- card texts ---------- */
export const TRACK_NAMES = {
  science: ["Abbey", "Library", "Aqueduct", "Theater", "University"],
  trade: ["Market", "Trading House", "Merchant Guild", "Bank", "Great Exchange"],
  politics: ["Town Hall", "Church", "Fortress", "Cathedral", "High Assembly"],
};
export const CARD_TEXT = {
  alchemist: "Before you roll, choose the results of both number dice.", crane: "Build one city improvement for one commodity less.",
  engineer: "Build a city wall for free.", inventor: "Swap two number tokens (not 2, 6, 8 or 12).",
  irrigation: "Take 2 grain for each fields hex next to your buildings.", medicine: "Upgrade a settlement to a city for 2 ore and 1 grain.",
  mining: "Take 2 ore for each mountains hex next to your buildings.", printer: "1 victory point.", roadBuilding: "Build two roads or ships for free.",
  smith: "Promote two knights for free.", bishop: "Move the robber and take a card from each player at its new hex.", constitution: "1 victory point.",
  deserter: "An opponent removes one knight; you may place one of the same strength.", diplomat: "Remove an open road or ship. Your own may be placed again for free.",
  intrigue: "Displace an opponent's knight that stands on one of your roads.", saboteur: "Players with at least your points discard half their hand.",
  spy: "Look at an opponent's progress cards and take one.", warlord: "Activate all your knights for free.", wedding: "Each player with more points gives you two cards.",
  commercialHarbor: "Offer each opponent a resource; they must give you a commodity back.", masterMerchant: "Look at the hand of a player with more points and take two cards.",
  merchant: "Place the merchant next to your building: 2:1 for that resource and 1 point.", merchantFleet: "Trade one card of your choice 2:1 for the rest of the turn.",
  resourceMonopoly: "Each opponent gives you up to two of a resource.", tradeMonopoly: "Each opponent gives you one of a commodity.",
  knight: "Move the robber and steal a card.", yearOfPlenty: "Take any two resources from the bank.", monopoly: "Every opponent gives you all their cards of one resource.", vp: "1 victory point.",
};
export const DEV_NAME = { knight: "Knight", roadBuilding: "Road Building", yearOfPlenty: "Year of Plenty", monopoly: "Monopoly", vp: "Victory Point" };
export const cardName = (c) => DEV_NAME[c] && !T.G?.opts.ck ? DEV_NAME[c] : title(c);
