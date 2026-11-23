// Castle Combo art: "Funny Pages" comic-panel cards with inked caricature portraits, over the
// "Gouache Caricature" painted backdrop. Everything is drawn from card data, no image files.
// Exposes window.Art.
(() => {
  const SH = { noble: "#2f80e0", faith: "#9150d8", scholar: "#33a845", military: "#e2402f", craft: "#f0861e", peasant: "#e8b818" };
  const SHIELD_NAME = { noble: "Nobility", faith: "Faith", scholar: "Scholarship", military: "Military", craft: "Craftsmanship", peasant: "Peasantry" };
  const INK = "#14121c";
  const LOC = { castle: { fill: "#3d8ff0", name: "Castle" }, village: { fill: "#f0a020", name: "Village" } };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- icons ----------
  const GLYPH = {
    noble: '<path d="M8 15l2-7 3 4 3-6 3 6 3-4 2 7z" fill="#fff"/>',
    faith: '<path d="M16 6v14M10.5 11h11" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    scholar: '<path d="M8 9c3-1 6-1 8 1 2-2 5-2 8-1v10c-3-1-6-1-8 1-2-2-5-2-8-1z" fill="#fff"/><path d="M16 10v10" stroke="#1b1420" stroke-width="1.3"/>',
    military: '<path d="M16 5l2 2v9h-4V7zM11 16h10v2.4H11zM15 18.4h2V22h-2z" fill="#fff"/>',
    craft: '<path d="M9 9h9v5H9zM15.5 14h2.4v9h-2.4z" fill="#fff"/>',
    peasant: '<path d="M16 22V9M16 12c-2-1-3-3-3-5 2 1 3 3 3 5zm0 0c2-1 3-3 3-5-2 1-3 3-3 5zm0 4c-2-1-3-3-3-5 2 1 3 3 3 5zm0 0c2-1 3-3 3-5-2 1-3 3-3 5z" fill="#fff" stroke="#fff" stroke-width="1"/>',
  };
  const SHIELD_PATH = "M4 4h24v11c0 7-6 12-12 14C10 27 4 22 4 15z";
  const shield = (s) => `<svg viewBox="0 0 32 32" class="ic" aria-label="${SHIELD_NAME[s]}"><title>${SHIELD_NAME[s]}</title><path d="${SHIELD_PATH}" fill="${SH[s]}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><g transform="translate(0 1)">${GLYPH[s]}</g></svg>`;
  const coin = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="gold"><title>Gold</title><circle cx="16" cy="16" r="13" fill="#ffc83a" stroke="${INK}" stroke-width="3"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#e59a12" stroke-width="2"/><path d="M13 12h6M13 20h6M16 10v12" stroke="#c97d06" stroke-width="2" stroke-linecap="round"/></svg>`;
  const key = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="key"><title>Key</title><g stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"><circle cx="11" cy="11" r="7" fill="#e8433a"/><path d="M15 15l11 11-3 3-2-2-2 2-2-2 2-2-6-6z" fill="#e8433a"/></g><circle cx="11" cy="11" r="2.6" fill="#fff"/></svg>`;
  const banner = (loc) => `<svg viewBox="0 0 24 32" class="ic" aria-label="${LOC[loc].name} banner"><title>${LOC[loc].name} banner</title><path d="M4 2h16v27l-8-6-8 6z" fill="${LOC[loc].fill}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>${loc === "castle" ? '<path d="M8 15v-6h2v2h1.6V9h1.6v2H15V9h2v6z" fill="#fff"/>' : '<path d="M7 15l5-5 5 5z" fill="#fff"/><path d="M9 15h6v3H9z" fill="#fff"/>'}</svg>`;
  const move = (to) => `<svg viewBox="0 0 32 32" class="ic" aria-label="messenger to ${LOC[to].name}"><title>Messenger goes to the ${LOC[to].name}</title><path d="M16 3l13 24H3z" fill="${to === "castle" ? "#9aa6bd" : "#a8703f"}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M16 ${to === "castle" ? "11l-5 8h10z" : "21l-5-8h10z"}" fill="#fff"/></svg>`;
  const distinct = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="different shield"><title>Each different shield</title><clipPath id="dsc"><path d="${SHIELD_PATH}"/></clipPath><g clip-path="url(#dsc)">${Object.values(SH).map((c, i) => `<rect x="${4 + i * 4}" y="0" width="4.2" height="32" fill="${c}"/>`).join("")}</g><path d="${SHIELD_PATH}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
  const missing = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="missing shield"><title>Each missing shield type</title><path d="${SHIELD_PATH}" fill="#fff" stroke="${INK}" stroke-width="2.4" stroke-dasharray="3 2.4" stroke-linejoin="round"/><text x="16" y="21" text-anchor="middle" font-size="14" font-weight="900" fill="${INK}" font-family="Bangers, Impact, sans-serif">?</text></svg>`;
  const facedown = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="face-down card"><title>Face-down card</title><rect x="7" y="3" width="18" height="26" rx="3" fill="#7d8aa6" stroke="${INK}" stroke-width="2.4"/><path d="M11 9h10M11 13h10" stroke="#fff" stroke-width="2"/></svg>`;
  const POUCH = `<path d="M11 5h10l-2.4 6h-5.2z" fill="#b8793e" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M13.4 11C6 14 4 19 5 24c1 4 5 5 11 5s10-1 11-5c1-5-1-10-8.4-13z" fill="#d9954f" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M12.5 11.6h7" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
  const pouchSvg = (label, mark) => `<svg viewBox="0 0 32 32" class="ic" aria-label="${label}"><title>${label}</title>${POUCH}${mark}</svg>`;
  const purse = () => pouchSvg("Purse", `<path d="M16 17.5v7M13 19.5h6M13 22.5h6" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".65"/>`);
  const storedGold = () => pouchSvg("Gold stored on purses", `<circle cx="22" cy="22" r="7.5" fill="#ffc83a" stroke="${INK}" stroke-width="2.4"/><circle cx="22" cy="22" r="3.2" fill="none" stroke="#e59a12" stroke-width="1.6"/>`);
  const richPurse = (min) => pouchSvg(`Purse holding ${min} or more gold`, `<circle cx="21.5" cy="22.5" r="8" fill="#fff" stroke="${INK}" stroke-width="2.4"/><text x="21.5" y="27" text-anchor="middle" font-size="12" font-weight="900" fill="${INK}" font-family="Bangers, Impact, sans-serif">${min}+</text>`);
  const discardIcon = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="discard a card"><title>Discard a card</title><rect x="7" y="3" width="18" height="26" rx="3" fill="#fff" stroke="${INK}" stroke-width="2.4"/><path d="M11 11l10 10M21 11l-10 10" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M11 11l10 10M21 11l-10 10" stroke="#e2402f" stroke-width="3" stroke-linecap="round"/></svg>`;
  const costCoin = (n) => `<svg viewBox="0 0 32 32" class="ic" aria-label="cost ${n}"><title>Card costing ${n}</title><circle cx="16" cy="16" r="13" fill="#ffc83a" stroke="${INK}" stroke-width="3"/><text x="16" y="22" text-anchor="middle" font-size="18" font-weight="900" fill="${INK}" font-family="Bangers, Impact, sans-serif">${n}</text></svg>`;
  const tinyShield = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="${SHIELD_PATH}" fill="#fff" stroke="${INK}" stroke-width="${(3.4 / k).toFixed(1)}" stroke-linejoin="round"/>`;
  const shieldsN = (n) => `<svg viewBox="0 0 32 32" class="ic" aria-label="${n} shield${n > 1 ? "s" : ""}"><title>Card with ${n} shield${n > 1 ? "s" : ""}</title>${n === 1 ? tinyShield(7, 5, 0.6) : tinyShield(0, 8, 0.5) + tinyShield(16, 8, 0.5)}</svg>`;
  const triples = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="three matching shields"><title>Each set of three matching shields</title>${tinyShield(8, 2, 0.45)}${tinyShield(2, 16, 0.45)}${tinyShield(16, 16, 0.45)}</svg>`;
  const space = (filled) => `<svg viewBox="0 0 32 32" class="ic" aria-label="${filled ? "occupied" : "empty"} space"><title>${filled ? "Occupied space of your 3 by 3 grid" : "Empty space of your 3 by 3 grid"}</title><rect x="5" y="4" width="22" height="24" rx="3.5" fill="${filled ? "#8aa0c4" : "#fff"}" stroke="${INK}" stroke-width="2.6"${filled ? "" : ' stroke-dasharray="4 3"'}/>${filled ? `<path d="M10 11h12M10 16h12M10 21h7" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>` : ""}</svg>`;
  const discCard = () => `<svg viewBox="0 0 32 32" class="ic" aria-label="card with a discount"><title>Card with a discount</title><rect x="5" y="3" width="22" height="26" rx="3" fill="#fff" stroke="${INK}" stroke-width="2.4"/><circle cx="16" cy="16" r="7.5" fill="#ffc83a" stroke="${INK}" stroke-width="2.2"/><text x="16" y="20" text-anchor="middle" font-size="10" font-weight="900" fill="${INK}" font-family="Bangers, Impact, sans-serif">−1</text></svg>`;
  const plus = '<span class="per">+</span>';
  const COUNT_ICON = {
    shield: (c) => c.s.map(shield).join(plus), banner: (c) => banner(c.loc), distinct, missing, triples, facedown, full: () => space(true), empty: () => space(false),
    cost: (c) => costCoin(c.n), nshields: (c) => shieldsN(c.n), discounts: discCard, purses: purse, keys: key, stored: storedGold, richPurses: (c) => richPurse(c.min),
  };
  const COUNT_WORD = {
    shield: (c) => c.s.map((x) => SHIELD_NAME[x]).join(" or ") + " shield", banner: (c) => LOC[c.loc].name + " banner", distinct: () => "different shield", missing: () => "missing shield type",
    triples: () => "set of 3 matching shields", facedown: () => "face-down card", full: () => "occupied space", empty: () => "empty space",
    cost: (c) => `card costing ${c.n}`, nshields: (c) => `card with ${c.n} shield${c.n > 1 ? "s" : ""}`, discounts: () => "card with a discount", purses: () => "purse card",
    keys: () => "key you hold", stored: () => "gold stored on your purses", richPurses: (c) => `purse holding ${c.min} or more gold`,
  };
  const OWN = new Set(["keys", "stored", "richPurses"]);
  const countIcon = (c) => COUNT_ICON[c.t](c);
  const countWord = (c) => COUNT_WORD[c.t](c);

  // ---------- card text ----------
  const res = (r) => (r === "gold" ? coin() : key());
  const amt = (g, k) => [g ? `<b>+${g}</b>${coin()}` : "", k ? `<b>+${k}</b>${key()}` : ""].join(" ") || "—";
  const loc2 = (l) => (l === "both" ? banner("castle") + banner("village") : banner(l));
  function effectHTML(a) {
    switch (a.k) {
      case "gain": return a.gold || a.keys ? amt(a.gold, a.keys) : `<span class="dim">no effect</span>`;
      case "all": return `<span class="lbl">All</span>${amt(a.gold, a.keys)}`;
      case "opp": return `<span class="lbl">Rivals</span>${amt(a.gold, a.keys)}`;
      case "per": return `<b>+${a.n}</b>${res(a.res)}<span class="per">per</span>${countIcon(a.per)}${a.from === "neighbor" ? `<span class="lbl nb">neighbour</span>` : ""}`;
      case "discount": return `${loc2(a.loc)}<b>−1</b>${coin()}`;
      case "purses": return `<span class="lbl">Each</span>${purse()}<b>+${a.n}</b>${coin()}`;
      case "fill": return `<span class="lbl">Fill</span>${a.count > 1 ? `<b>${a.count}</b>` : ""}${purse()}`;
      case "discard": return `${discardIcon()}${banner(a.loc)}<span class="per">gain its cost</span>${coin()}`;
    }
    return "";
  }
  const effectsHTML = (list) => list.map((a) => `<span class="ef">${effectHTML(a)}</span>`).join('<span class="per and">and</span>');
  const abilityHTML = (c) => (c.alt ? `<span class="opt">${effectsHTML(c.ability)}</span><span class="or">or</span><span class="opt">${effectsHTML(c.alt)}</span>` : effectsHTML(c.ability));
  const give = (x, k) => [x ? `${x} gold` : "", k ? `${k} key${k > 1 ? "s" : ""}` : ""].filter(Boolean).join(" and ");
  function effectText(a) {
    switch (a.k) {
      case "gain": return a.gold || a.keys ? `Gain ${give(a.gold, a.keys)}.` : "No immediate effect.";
      case "all": return `Every player gains ${give(a.gold, a.keys)}.`;
      case "opp": return `Each other player gains ${give(a.gold, a.keys)}.`;
      case "per": return `Gain ${a.n} ${a.res === "gold" ? "gold" : a.n > 1 ? "keys" : "key"} for each ${countWord(a.per)} in ${a.from === "neighbor" ? "the castle of a neighbour you choose" : "your castle"}.`;
      case "discount": return `From now on, ${a.loc === "both" ? "every card" : LOC[a.loc].name + " cards"} cost${a.loc === "both" ? "s" : ""} you 1 gold less.`;
      case "purses": return `Put ${a.n} gold from the supply on each of your purse cards, up to its limit.`;
      case "fill": return `Fill ${a.count === 1 ? "one" : a.count} of your purse cards to its limit with gold from the supply.`;
      case "discard": return `Discard a card from the ${LOC[a.loc].name} row and gain its cost in gold.`;
    }
    return "";
  }
  const effectsText = (list) => list.map(effectText).join(" ");
  const abilityText = (c) => (c.alt ? `Choose one: ${effectsText(c.ability)} Or: ${effectsText(c.alt)}` : effectsText(c.ability));
  const SCOPE = { row: "in its row", col: "in its column", line: "in its row and column" };
  const SPOT = { corner: "in a corner", center: "in the centre", edge: "in the middle of an edge", top: "in the top row", bottom: "in the bottom row", left: "in the left column", right: "in the right column", mid: "in the middle row", midcol: "in the middle column" };
  const P = (n) => `<span class="pts">${n}</span>`;
  function scoreHTML(s) {
    switch (s.k) {
      case "per": return `${P(s.n)}<span class="per">per</span>${countIcon(s.per)}${SCOPE[s.scope] ? `<span class="lbl sm">${SCOPE[s.scope]}</span>` : ""}`;
      case "set": return `${P(s.n)}<span class="per">per set</span><span class="grp">${s.of.map(countIcon).join(plus)}</span>`;
      case "group": return `${P(s.n)}<span class="per">per ${s.size}</span>${countIcon(s.per)}`;
      case "if": return `${P(s.n)}<span class="per">${s.test === "none" ? "if no" : "if any"}</span>${countIcon(s.when)}`;
      case "purse": return `${P(s.n)}<span class="per">per</span>${coin()}<span class="lbl sm">stored here, max ${s.cap}</span>`;
      case "spot": return `${P(s.n)}<span class="lbl sm">${SPOT[s.where]}</span>`;
    }
    return "";
  }
  const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  function scoreText(s) {
    switch (s.k) {
      case "per": return `${pl(s.n, "point")} for each ${countWord(s.per)}${OWN.has(s.per.t) ? "" : SCOPE[s.scope] ? " " + SCOPE[s.scope] : " in your castle"}.`;
      case "set": return `${pl(s.n, "point")} for each set of ${s.of.map(countWord).join(", ")}.`;
      case "group": return `${pl(s.n, "point")} for each ${s.size} ${countWord(s.per)}s in your castle.`;
      case "if": return `${pl(s.n, "point")} ${s.test === "none" ? "if you have no" : "if you have at least one"} ${countWord(s.when)}.`;
      case "purse": return `At the end, leftover gold is stored here, up to ${s.cap}. ${pl(s.n, "point")} per gold stored.`;
      case "spot": return `${pl(s.n, "point")} if this card ends ${SPOT[s.where]} of your 3×3 grid.`;
    }
    return "";
  }

  // ---------- caricature portraits ----------
  const hashStr = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const SKIN = ["#ffd9b8", "#f6c49a", "#e8a777", "#c98557", "#9a6340", "#ffe3cc"];
  const HAIR = ["#5b3a1e", "#2b2b3a", "#e8c25a", "#b8462c", "#d9d9e3", "#7a4b2a"];
  const WOMAN = /\b(Queen|Her Majesty|Princess|Duchess|Chatelaine|Nun|Mother|Witch|Devout|Farmhand|Spice Merchant)\b/;
  const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  const shade = (hex, k) => mix(hex, "#000000", 1 - k);

  // Geometry: parts in draw order, { d, fill } shapes and { d, line, w } strokes, coloured by role.
  const HAT_BY_NAME = [[/Queen Mother|Her Majesty|Princess|Duchess|Chatelaine/, "tiara"], [/Jester/, "jester"], [/His Majesty|Prince|Baron/, "crown"], [/His Holiness|Cardinal/, "mitre"],
    [/Astronomer|Alchemist|Apothecary|Inventor|Doctor|Philosopher/, "wizard"], [/Witch/, "witch"], [/Monk|Pilgrim|Vicar|Chaplain/, "hood"]];
  const HAT_BY_ROLE = { noble: "beret", faith: "hood", scholar: "mortar", military: "helm", craft: "cap" };
  function hatKind(card, woman, role) {
    const named = HAT_BY_NAME.find(([re]) => re.test(card.name));
    if (named) return named[1];
    if (woman && role === "faith") return null;
    return role === "peasant" ? (woman ? "kerchief" : "straw") : HAT_BY_ROLE[role];
  }
  function caricature(card) {
    const r = rnd(hashStr(card.name + "#" + card.id) ^ 4242), pick = (a) => a[Math.floor(r() * a.length)];
    const woman = WOMAN.test(card.name), role = card.shields[0];
    const h = 52 + r() * 16, T = 20 + (68 - h) * 0.5, chin = T + h;
    const tw = 10 + r() * 8, jw = woman ? 9 + r() * 6 : 8 + r() * 17, cw = woman ? 2 + r() * 3 : 3 + r() * 10;
    const dir = r() > 0.5 ? 1 : -1, cx = 50 + dir * 2.5, s = h / 50;
    const parts = [], f = (n) => n.toFixed(1);
    const add = (fill, d) => parts.push({ fill, d }), line = (col, d, w = 2) => parts.push({ line: col, d, w });
    const sh = 14 + r() * 8;
    add("cloth", `M${50 - sh - 6} 100C${50 - sh - 4} ${chin + 10} ${50 - sh} ${chin + 4} 50 ${chin + 4}S${50 + sh + 4} ${chin + 10} ${50 + sh + 6} 100z`);
    add("skinDark", `M44 ${f(chin - 6)}h12v12h-12z`);
    if (role === "noble" || role === "scholar") add("white", `M${50 - sh} ${chin + 4}q${sh / 2} 7 ${sh} 2q${sh / 2} 5 ${sh} -2q-${sh} -8 -${sh * 2} 0z`);
    if (role === "military") add("metal", `M${50 - sh - 2} ${chin + 8}q${sh + 2} -10 ${sh * 2 + 4} 0v10h-${sh * 2 + 4}z`);
    if (role === "peasant" || role === "craft") add("cloth2", `M44 ${chin + 4}l6 9 6-9z`);
    if (woman && role !== "faith") {
      add("hair", `M${f(cx - tw - 7)} ${f(T + h * 0.45)}a${f(tw + 7)} ${f(h * 0.5)} 0 1 1 ${f(tw * 2 + 14)} 0a${f(tw + 7)} ${f(h * 0.5)} 0 1 1 -${f(tw * 2 + 14)} 0z`);
      add("hair", `M${f(cx - tw - 7)} ${f(T + h * 0.45)}h9v${f(h * 0.62)}q-5 4 -9 0zM${f(cx + tw - 2)} ${f(T + h * 0.45)}h9v${f(h * 0.62)}q-4 4 -9 0z`);
    }
    if (woman && role === "faith") add("veil", `M${f(cx - tw - 5)} ${f(chin + 8)}C${f(cx - tw - 8)} ${f(T - 2)} ${f(cx + tw + 8)} ${f(T - 2)} ${f(cx + tw + 5)} ${f(chin + 8)}z`);
    add("skin", `M${f(cx - tw - 4)} ${f(T + h * 0.42)}a5 7 0 1 0 1 0z`);
    add("skin", `M${f(cx + tw + 4)} ${f(T + h * 0.42)}a5 7 0 1 1 -1 0z`);
    const head = `M${f(cx)} ${f(T)}C${f(cx + tw * 0.7)} ${f(T)} ${f(cx + tw)} ${f(T + h * 0.12)} ${f(cx + tw)} ${f(T + h * 0.32)}C${f(cx + tw)} ${f(T + h * 0.5)} ${f(cx + jw)} ${f(T + h * 0.6)} ${f(cx + jw)} ${f(T + h * 0.76)}C${f(cx + jw)} ${f(T + h * 0.94)} ${f(cx + cw)} ${f(chin)} ${f(cx)} ${f(chin)}C${f(cx - cw)} ${f(chin)} ${f(cx - jw)} ${f(T + h * 0.94)} ${f(cx - jw)} ${f(T + h * 0.76)}C${f(cx - jw)} ${f(T + h * 0.6)} ${f(cx - tw)} ${f(T + h * 0.5)} ${f(cx - tw)} ${f(T + h * 0.32)}C${f(cx - tw)} ${f(T + h * 0.12)} ${f(cx - tw * 0.7)} ${f(T)} ${f(cx)} ${f(T)}z`;
    add("skin", head);
    parts.push({ shade: head, dir });
    if (woman && role === "faith") add("white", `M${f(cx - tw - 1)} ${f(T + 8)}C${f(cx - tw)} ${f(T - 4)} ${f(cx + tw)} ${f(T - 4)} ${f(cx + tw + 1)} ${f(T + 8)}v4C${f(cx + tw)} ${f(T + 2)} ${f(cx - tw)} ${f(T + 2)} ${f(cx - tw - 1)} ${f(T + 12)}z`);
    if (!woman) {
      if (r() > 0.3) add("hair", `M${f(cx - tw - 1)} ${f(T + h * 0.45)}c-4 -6 -3 -14 2 -18c0 6 2 10 4 12zM${f(cx + tw + 1)} ${f(T + h * 0.45)}c4 -6 3 -14 -2 -18c0 6 -2 10 -4 12z`);
    } else if (role !== "faith") add("hair", `M${f(cx - tw)} ${f(T + h * 0.3)}C${f(cx - tw)} ${f(T - 4)} ${f(cx + tw)} ${f(T - 4)} ${f(cx + tw)} ${f(T + h * 0.3)}C${f(cx + 4)} ${f(T + 6)} ${f(cx - 4)} ${f(T + 10)} ${f(cx - tw)} ${f(T + h * 0.3)}z`);
    const ey = T + h * 0.36, esp = 4.6 + r() * 2.6, eyeType = pick([0, 0, 0, 1, 2]);
    for (const k of [-1, 1]) {
      const x = cx + dir * 2 + k * esp;
      if (eyeType === 1) { add("ink", `M${f(x - 1.9)} ${f(ey)}a1.9 2.3 0 1 0 3.8 0a1.9 2.3 0 1 0 -3.8 0z`); continue; }
      const rx = eyeType === 2 ? 4.6 : 3.6, ry = eyeType === 2 ? 5 : 4;
      add("white", `M${f(x - rx)} ${f(ey)}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 -${rx * 2} 0z`);
      add("ink", `M${f(x + dir * 1.4 - 1.8)} ${f(ey + 0.6)}a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0z`);
      if (eyeType === 0) add("skinDark", `M${f(x - rx - 0.6)} ${f(ey + 0.4)}a${rx + 0.6} ${ry + 0.4} 0 0 1 ${f(rx * 2 + 1.2)} 0z`);
      if (!woman) line("skinDark", `M${f(x - 3)} ${f(ey + ry + 1.4)}q3 2.2 6 0`, 1.2);
    }
    const bw = woman ? 1.6 : 2.6 + r() * 1.6, tilt = (r() - 0.5) * 6;
    for (const k of [-1, 1]) {
      const x = cx + dir * 2 + k * esp;
      line("hair", `M${f(x - 4)} ${f(ey - 6.5 - k * tilt / 2)}q4 ${f(-3 + k * tilt / 3)} 8 ${f(k * tilt / 2)}`, bw);
    }
    const L = (woman ? 13 : 20) + r() * (woman ? 8 : 16), nx = cx + dir * 2, ny = ey + 1, nt = pick(woman ? [0, 1] : [0, 1, 2, 2]);
    const dx = (v) => f(nx + dir * v), dy = (v) => f(ny + v * s);
    if (nt === 0) add("nose", `M${dx(-1)} ${dy(0)}C${dx(3)} ${dy(5)} ${dx(L * 0.8)} ${dy(10)} ${dx(L)} ${dy(15)}C${dx(L * 0.6)} ${dy(17)} ${dx(4)} ${dy(18)} ${dx(-2)} ${dy(15)}z`);
    else if (nt === 1) { add("nose", `M${dx(-1)} ${dy(0)}C${dx(2)} ${dy(4)} ${dx(3)} ${dy(8)} ${dx(3)} ${dy(10)}z`); add("nose", `M${dx(1 - L * 0.18)} ${dy(13)}a${f(4 + L * 0.18)} ${f(3.6 + L * 0.13)} 0 1 0 ${f(8 + L * 0.36)} 0a${f(4 + L * 0.18)} ${f(3.6 + L * 0.13)} 0 1 0 -${f(8 + L * 0.36)} 0z`); }
    else add("nose", `M${dx(-1)} ${dy(-1)}C${dx(7)} ${dy(0)} ${dx(L)} ${dy(7)} ${dx(L * 0.85)} ${dy(17)}C${dx(L * 0.55)} ${dy(19)} ${dx(5)} ${dy(16)} ${dx(-1)} ${dy(14)}z`);
    parts.push({ glint: `M${dx(L * 0.45)} ${dy(7)}a1.8 1.2 0 1 0 0.1 0z` });
    const my = Math.min(chin - 5, ny + 20 * s + 3), mt = pick([0, 1, 2]);
    if (mt === 0) line("ink", `M${f(cx - 5)} ${f(my)}q${f(5 + dir * 2)} ${f(3 + dir)} 11 ${f(-2 * dir)}`, 1.8);
    else if (mt === 1) { add("mouth", `M${f(cx - 6)} ${f(my - 1)}q6 8 12 0z`); add("white", `M${f(cx - 2)} ${f(my - 1)}h4v2.6h-4z`); }
    else line("ink", `M${f(cx - 5)} ${f(my + 1.5)}q5 -4 10 0`, 1.8);
    const fh = woman ? 0 : pick([0, 1, 1, 2, 3]), mx = nx + dir * 1.5, mty = Math.min(ny + 18 * s, my - 2);
    if (fh === 1) add("hair", `M${f(mx)} ${f(mty)}c-4 -2 -9 -1 -11 3c-2 3 -6 3 -7 0c2 5 9 5 12 1c3 -2 5 -3 6 -4zM${f(mx)} ${f(mty)}c4 -2 9 -1 11 3c2 3 6 3 7 0c-2 5 -9 5 -12 1c-3 -2 -5 -3 -6 -4z`);
    if (fh === 2) add("hair", `M${f(mx - 9)} ${f(mty + 1)}c3 -5 15 -5 18 0c1 5 -2 9 -4 9c-2 -3 -5 -3 -5 -3s-3 0 -5 3c-2 0 -5 -4 -4 -9z`);
    if (fh === 3) add("hair", `M${f(cx - jw * 0.7)} ${f(T + h * 0.8)}C${f(cx - 4)} ${f(chin + 2)} ${f(cx + dir * 3)} ${f(chin + 12)} ${f(cx + dir * 4)} ${f(chin + 14)}C${f(cx + 6)} ${f(chin + 2)} ${f(cx + jw * 0.7)} ${f(T + h * 0.8)} ${f(cx + jw * 0.7)} ${f(T + h * 0.8)}z`);
    add("blush", `M${f(cx - esp - 7)} ${f(ey + 9)}a4 2.6 0 1 0 8 0a4 2.6 0 1 0 -8 0zM${f(cx + esp - 1)} ${f(ey + 9)}a4 2.6 0 1 0 8 0a4 2.6 0 1 0 -8 0z`);
    const W = tw + 2;
    const hats = {
      tiara: () => (add("hair", `M${f(cx - 8)} ${f(T + 2)}c-2 -14 18 -14 16 0z`), add("gold", `M${f(cx - tw + 3)} ${f(T + 4)}l2 -9 4 5 4 -9 4 9 4 -5 2 9z`)),
      beret: () => (add("cloth", `M${f(cx - W - 2)} ${f(T + 8)}C${f(cx - W - 6)} ${f(T - 12)} ${f(cx + W + 6)} ${f(T - 12)} ${f(cx + W + 2)} ${f(T + 8)}C${f(cx + W - 4)} ${f(T + 2)} ${f(cx - W + 4)} ${f(T + 2)} ${f(cx - W - 2)} ${f(T + 8)}z`), add("gold", `M${f(cx + dir * 4)} ${f(T - 4)}c${dir * 6} -12 ${dir * 16} -14 ${dir * 22} -10c${-dir * 8} 0 ${-dir * 14} 6 ${-dir * 20} 14z`)),
      jester: () => (add("cloth", `M${f(cx - W)} ${f(T + 6)}C${f(cx - W - 10)} ${f(T - 10)} ${f(cx - W - 16)} ${f(T - 8)} ${f(cx - W - 18)} ${f(T + 4)}C${f(cx - 6)} ${f(T - 16)} ${f(cx + 6)} ${f(T - 16)} ${f(cx + W + 18)} ${f(T + 4)}C${f(cx + W + 16)} ${f(T - 8)} ${f(cx + W + 10)} ${f(T - 10)} ${f(cx + W)} ${f(T + 6)}z`), add("gold", `M${f(cx - W - 21)} ${f(T + 4)}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0zM${f(cx + W + 15)} ${f(T + 4)}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0z`)),
      crown: () => (add("gold", `M${f(cx - W)} ${f(T + 6)}l-2 -22 ${f(W * 0.45)} 11 ${f(W * 0.55)} -18 ${f(W * 0.55)} 18 ${f(W * 0.45)} -11 -2 22z`), add("cloth2", `M${f(cx - W + 1)} ${f(T + 2)}h${f(W * 2 - 2)}v5h-${f(W * 2 - 2)}z`), add("gem", `M${f(cx - 2.6)} ${f(T - 6)}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0z`)),
      hood: () => add("cloth", `M${f(cx - tw - 6)} ${f(T + h * 0.5)}C${f(cx - tw - 6)} ${f(T - 14)} ${f(cx + tw + 6)} ${f(T - 14)} ${f(cx + tw + 6)} ${f(T + h * 0.5)}l-4 0C${f(cx + tw)} ${f(T - 2)} ${f(cx - tw)} ${f(T - 2)} ${f(cx - tw - 2)} ${f(T + h * 0.5)}z`),
      mitre: () => (add("cloth", `M${f(cx - W + 2)} ${f(T + 6)}C${f(cx - W)} ${f(T - 16)} ${f(cx - 4)} ${f(T - 28)} ${f(cx)} ${f(T - 32)}C${f(cx + 4)} ${f(T - 28)} ${f(cx + W)} ${f(T - 16)} ${f(cx + W - 2)} ${f(T + 6)}z`), line("gold", `M${f(cx)} ${f(T - 22)}v20M${f(cx - 6)} ${f(T - 14)}h12`, 3)),
      wizard: () => (add("cloth", `M${f(cx - W - 8)} ${f(T + 6)}q${f(W + 8)} -6 ${f(W * 2 + 16)} 0l-${f(W + 2)} -6C${f(cx + 8)} ${f(T - 16)} ${f(cx + 2 + dir * 14)} ${f(T - 30)} ${f(cx + dir * 22)} ${f(T - 26)}C${f(cx + dir * 4)} ${f(T - 18)} ${f(cx - 4)} ${f(T - 8)} ${f(cx - W + 2)} ${f(T)}z`), add("gold", `M${f(cx - 4)} ${f(T - 8)}l1.5 3 3.2.4-2.4 2.2.7 3.2-3-1.6-3 1.6.7-3.2-2.4-2.2 3.2-.4z`)),
      witch: () => (add("veil", `M${f(cx - W - 8)} ${f(T + 6)}q${f(W + 8)} -6 ${f(W * 2 + 16)} 0l-${f(W + 2)} -6C${f(cx + 8)} ${f(T - 16)} ${f(cx + 2 + dir * 14)} ${f(T - 30)} ${f(cx + dir * 22)} ${f(T - 26)}C${f(cx + dir * 4)} ${f(T - 18)} ${f(cx - 4)} ${f(T - 8)} ${f(cx - W + 2)} ${f(T)}z`), add("gold", `M${f(cx - W + 2)} ${f(T)}h${f(W * 2 - 4)}v4h-${f(W * 2 - 4)}z`)),
      mortar: () => (add("ink", `M${f(cx - W - 6)} ${f(T - 2)}l${f(W + 6)} -9 ${f(W + 6)} 9 -${f(W + 6)} 8z`), add("ink", `M${f(cx - W + 3)} ${f(T + 1)}v6h${f(W * 2 - 6)}v-6z`), line("cloth", `M${f(cx + W + 4)} ${f(T - 2)}v12`, 2)),
      helm: () => (add("metal", `M${f(cx - W - 1)} ${f(T + 10)}C${f(cx - W - 1)} ${f(T - 14)} ${f(cx + W + 1)} ${f(T - 14)} ${f(cx + W + 1)} ${f(T + 10)}z`), add("metalDark", `M${f(cx - W - 7)} ${f(T + 8)}h${f(W * 2 + 14)}l-3 5h-${f(W * 2 + 8)}z`), add("cloth", `M${f(cx)} ${f(T - 8)}c${dir * 6} -14 ${dir * 18} -16 ${dir * 22} -10c${-dir * 8} 0 ${-dir * 14} 4 ${-dir * 18} 12z`)),
      cap: () => (add("cloth", `M${f(cx - W - 3)} ${f(T + 8)}C${f(cx - W - 6)} ${f(T - 12)} ${f(cx + W + 14)} ${f(T - 16)} ${f(cx + dir * (W + 10))} ${f(T + 2)}C${f(cx + W)} ${f(T + 4)} ${f(cx - W)} ${f(T + 4)} ${f(cx - W - 3)} ${f(T + 8)}z`), add("cloth2", `M${f(cx - W - 3)} ${f(T + 5)}h${f(W * 2 + 6)}v4h-${f(W * 2 + 6)}z`)),
      kerchief: () => add("cloth", `M${f(cx - tw - 2)} ${f(T + 10)}C${f(cx - tw)} ${f(T - 8)} ${f(cx + tw)} ${f(T - 8)} ${f(cx + tw + 2)} ${f(T + 10)}l${dir * 6} 6c-6 -4 -10 -6 -${f(tw)} -10c-6 2 -12 6 -${f(tw + 4)} 4z`),
      straw: () => (add("straw", `M${f(cx)} ${f(T - 14)}C${f(cx + 10)} ${f(T - 14)} ${f(cx + W)} ${f(T - 4)} ${f(cx + W)} ${f(T + 4)}h-${f(W * 2)}C${f(cx - W)} ${f(T - 4)} ${f(cx - 10)} ${f(T - 14)} ${f(cx)} ${f(T - 14)}z`), add("straw", `M${f(cx - W - 12)} ${f(T + 6)}q${f(W + 12)} -8 ${f(W * 2 + 24)} 0q-${f(W + 12)} 5 -${f(W * 2 + 24)} 0z`), add("cloth", `M${f(cx - W)} ${f(T)}h${f(W * 2)}v4h-${f(W * 2)}z`)),
    };
    hats[hatKind(card, woman, role)]?.();
    return { parts, skin: SKIN[Math.floor(r() * 6)], hair: HAIR[Math.floor(r() * 6)], role, dir };
  }

  const portraitCache = new Map();
  let uid = 0;
  function portrait(card) {
    if (portraitCache.has(card.id)) return portraitCache.get(card.id).replaceAll("@@", "p" + uid++);
    const g = caricature(card);
    const COL = { skin: g.skin, skinDark: shade(g.skin, 0.82), nose: mix(g.skin, "#ec6b55", 0.35), hair: g.hair, cloth: SH[g.role], cloth2: SH[card.shields[1] ?? (g.role === "noble" ? "military" : "noble")],
      white: "#fffaf2", ink: "#1b1420", gold: "#ffc531", gem: "#e2402f", metal: "#c3cbd9", metalDark: "#8d97ab", mouth: "#7a1f2b", blush: "#ff7d7d", veil: "#3a3350", straw: "#f0cc6a" };
    let body = "";
    for (const p of g.parts) {
      if (p.shade) { body += `<clipPath id="c@@"><path d="${p.shade}"/></clipPath><g clip-path="url(#c@@)"><ellipse cx="${50 - p.dir * 26}" cy="60" rx="22" ry="44" fill="url(#h@@)"/></g><path d="${p.shade}" fill="none" stroke="${INK}" stroke-width="2.6"/>`; continue; }
      if (p.glint) { body += `<path d="${p.glint}" fill="#fff" opacity=".9"/>`; continue; }
      if (p.line) { body += `<path d="${p.d}" fill="none" stroke="${INK}" stroke-width="${p.w + 0.4}" stroke-linecap="round"/>`; continue; }
      if (p.fill === "blush") { body += `<path d="${p.d}" fill="${COL.blush}" opacity=".45"/>`; continue; }
      body += `<path d="${p.d}" fill="${COL[p.fill]}"${p.fill !== "ink" ? ` stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"` : ""}/>`;
    }
    const svg = `<svg viewBox="0 -12 100 112" class="portrait" aria-hidden="true"><defs><pattern id="h@@" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="1.6" cy="1.6" r=".85" fill="${INK}" opacity=".55"/></pattern></defs>${body}</svg>`;
    portraitCache.set(card.id, svg);
    return svg.replaceAll("@@", "p" + uid++);
  }

  // ---------- cards ----------
  // opts: { price } shows a discounted price when it differs from the printed cost.
  // Long names shrink so they stay inside the caption box.
  const nameSize = (n) => (n.length <= 11 ? 10.5 : n.length <= 14 ? 8.8 : n.length <= 17 ? 7.6 : 6.6);
  function card(c, opts = {}) {
    const price = opts.price ?? c.cost, cheaper = price < c.cost, purse = c.score.k === "purse" && opts.stored != null;
    return `<div class="cc-card ${c.loc}" data-id="${c.id}" title="${esc(c.name)}: ${esc(abilityText(c))} ${esc(scoreText(c.score))}">
      <div class="cc-top"><div class="cc-cost${cheaper ? " cheaper" : ""}">${coin()}<b>${price}</b>${cheaper ? `<s>${c.cost}</s>` : ""}</div>
        <div class="cc-shields">${c.shields.map(shield).join("")}</div></div>
      <div class="cc-art">${portrait(c)}</div>
      <div class="cc-flag">${banner(c.loc)}</div>
      ${c.move ? `<div class="cc-mv">${move(c.move)}</div>` : ""}
      ${purse ? `<div class="cc-stored${opts.stored ? "" : " none"}" title="Gold stored here">${coin()}<b>${opts.stored}</b></div>` : ""}
      <div class="cc-name" style="font-size:${nameSize(c.name)}cqw">${esc(c.name)}</div>
      <div class="cc-abil${c.alt ? " alt" : ""}">${abilityHTML(c)}</div>
      <div class="cc-scroll">${scoreHTML(c.score)}</div>
    </div>`;
  }
  function back(loc, label = "", attrs = "") {
    const pal = loc === "castle" ? ["#3d8ff0", "#1d5fb8"] : ["#f0a020", "#b86e00"];
    const art = loc === "castle"
      ? `<path d="M30 112V70h10v8h8v-8h10v8h8v-8h10v42z" fill="#fff"/><path d="M42 70V44l12-16 12 16v26z" fill="#fff"/><path d="M48 112v-14a6 6 0 0112 0v14z" fill="${pal[1]}"/><path d="M54 28V10l12 5-12 5" fill="#ffc83a" stroke="${INK}" stroke-width="2"/>`
      : `<path d="M22 112V84l14-12 14 12v28zM50 112V78l16-14 16 14v34z" fill="#fff"/><path d="M30 112v-10h10v10zM60 112V98h12v14z" fill="${pal[1]}"/><circle cx="84" cy="40" r="10" fill="#ffc83a" stroke="${INK}" stroke-width="2"/>`;
    return `<div class="cc-back ${loc}" ${attrs}><svg viewBox="0 0 108 150" preserveAspectRatio="xMidYMid slice"><rect width="108" height="150" fill="${pal[0]}"/><g fill="#fff" opacity=".18">${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i % 6) * 20 + 4}" cy="${Math.floor(i / 6) * 16 + 4}" r="3"/>`).join("")}</g><circle cx="54" cy="80" r="44" fill="${pal[1]}" opacity=".45"/><g stroke="${INK}" stroke-width="3" stroke-linejoin="round">${art}</g><text x="54" y="138" text-anchor="middle" font-size="15" letter-spacing="1" fill="#fff" stroke="${INK}" stroke-width="3" paint-order="stroke" font-family="Bangers, Impact, sans-serif">${loc === "castle" ? "CASTLE" : "VILLAGE"}</text></svg>${label}</div>`;
  }
  // A face-down card in a tableau: no banner, no shields, just the compensation.
  const faceDownCard = (c) => back(c?.loc ?? "castle", `<span class="cc-comp">+6 ${coin()} +2 ${key()}</span>`, `data-facedown${c ? ` title="Face down: ${esc(c.name)}"` : ""}`);

  function pawn() {
    return `<svg viewBox="0 0 60 80" class="pawn" aria-label="Messenger"><g stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"><ellipse cx="30" cy="72" rx="22" ry="6" fill="#6c4bd8"/><path d="M14 72c0-18 6-34 16-34s16 16 16 34z" fill="#6c4bd8"/><circle cx="30" cy="26" r="12" fill="#ffd9b8"/><path d="M12 22c4-14 32-14 36 0z" fill="#6c4bd8"/></g><path d="M42 14c8-10 16-8 16-2-6-2-10 0-14 6z" fill="#ff6fa3" stroke="${INK}" stroke-width="2"/><circle cx="26" cy="27" r="1.8" fill="#222"/><circle cx="34" cy="27" r="1.8" fill="#222"/><path d="M30 28c6 2 7 7 1 7" stroke="#222" stroke-width="1.8" fill="#f2a08a"/></svg>`;
  }

  // ---------- painted backdrop ----------
  const tree = (x, y, r, c) => `<g><rect x="${x - 3}" y="${y}" width="6" height="${r * 1.2}" fill="#6a3b1c"/><circle cx="${x}" cy="${y - r * 0.2}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.5}" r="${r * 0.45}" fill="#fff" opacity=".18"/></g>`;
  const backdrop = () => `<svg viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="skyD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb2df"/><stop offset=".6" stop-color="#cfe6ee"/><stop offset="1" stop-color="#f6e2b8"/></linearGradient>
    <filter id="softD"><feGaussianBlur stdDeviation="3"/></filter><filter id="softD2"><feGaussianBlur stdDeviation="1.2"/></filter></defs>
    <rect width="1200" height="760" fill="url(#skyD)"/>
    <g filter="url(#softD)" fill="#fff" opacity=".75" class="clouds"><ellipse cx="220" cy="120" rx="120" ry="30"/><ellipse cx="300" cy="100" rx="70" ry="34"/><ellipse cx="980" cy="90" rx="110" ry="28"/></g>
    <path d="M0 360c140-110 260-140 400-90s260 20 380-70 300-40 420 40v520H0z" fill="#8fb3c9" filter="url(#softD)"/>
    <path d="M0 430c200-80 420-110 640-60s400 20 560-40v430H0z" fill="#7aa36a" filter="url(#softD2)"/>
    <g transform="translate(700 150)" filter="url(#softD2)">
      <path d="M30 230V110h44v120zM250 230V110h44v120z" fill="#f2efe8"/><path d="M22 112l30-70 30 70zM242 112l30-70 30 70z" fill="#3f6fb8"/>
      <path d="M74 230V140h176v90z" fill="#e8e3d8"/><path d="M130 140V50h64v90z" fill="#f2efe8"/><path d="M118 52l44-86 44 86z" fill="#3f6fb8"/>
      <path d="M144 230v-44a18 18 0 0136 0v44z" fill="#6a4a3a"/><path d="M162 -34v-36l30 12-30 12" fill="#e8c24a"/>
    </g>
    ${tree(120, 470, 34, "#e8862e")}${tree(190, 488, 26, "#d4442c")}${tree(560, 450, 30, "#f0b23a")}${tree(1110, 470, 34, "#d9622e")}${tree(1040, 490, 22, "#f0b23a")}
    <path d="M0 560c240-40 520-50 760-10s320 20 440-10v220H0z" fill="#d9a35a"/>
    <g filter="url(#softD2)"><path d="M60 600v-56l30-26 30 26v56z" fill="#f6e2c0"/><path d="M52 548l38-36 38 36z" fill="#b8492c"/><path d="M150 610v-44l26-22 26 22v44z" fill="#f6e2c0"/><path d="M142 568l34-30 34 30z" fill="#d9762e"/>
    <path d="M1000 610v-50l28-24 28 24v50z" fill="#f6e2c0"/><path d="M992 562l36-34 36 34z" fill="#b8492c"/></g>
    <rect y="640" width="1200" height="120" fill="#c48a44"/>
  </svg>`;

  window.Art = { SH, SHIELD_NAME, card, back, faceDownCard, pawn, backdrop, portrait, shield, coin, key, banner, move, purse, discardIcon, abilityText, scoreText, abilityHTML, scoreHTML, effectsHTML, effectsText };
})();
