// Spot It symbols and card layout, shared by the game, the prototypes and the tests.
// Needs FOOT from footprints.js: for each symbol, the farthest inked pixel from the centre of its
// square box, as a fraction of half the box side. A circle of that radius holds the symbol at any rotation.

// 57 symbols for the classic deck (emoji glyphs, rendered with Noto Color Emoji).
const SYM = ["🍎", "🍌", "🍇", "🍉", "🍓", "🍒", "🍍", "🥕", "🌽", "🍄", "🌵", "🌲", "🌻", "🌹", "🍁", "🍀", "⭐", "🌙", "☀️", "⚡", "❄️", "🔥", "💧", "🌈", "☁️", "⛄", "🐶", "🐱", "🐭", "🐰", "🦊", "🐼", "🐸", "🐵", "🐔", "🐧", "🐢", "🐙", "🦋", "🐞", "🐝", "🦄", "🐳", "🦖", "👻", "💀", "🎃", "🎈", "🎁", "🔑", "💡", "⏰", "⚓", "🚀", "✏️", "🎸", "🎯"];
// Symbols 57–72 join for the 73-card deck (led by the puppy drawing), 73–90 for the 91-card deck (led by the dog drawing).
SYM.push("@puppy", "🐷", "🐮", "🐻", "🦁", "🦒", "🐘", "🦔", "🐬", "🦀", "🐌", "🍋", "🍑", "🥝", "🍩", "🍪",
  "@dog", "🎂", "🍕", "🌮", "⚽", "🏀", "🎲", "🧩", "👑", "💎", "🔔", "📷", "🎨", "🛸", "🧲", "☂️", "🧁", "🦜");
const ART = { "@puppy": "puppy", "@dog": "dog" };
const ART_BASE = typeof document !== "undefined" ? document.currentScript?.dataset.art ?? "/art/" : "/art/";
const symInner = (key) => (ART[key] ? `<img src="${ART_BASE}${ART[key]}.png" alt="" draggable="false">` : key);
const EMOJI_EM = 0.74; // an emoji's font-size as a fraction of its box side

function rng(seed) { let x = (seed * 2654435761) % 4294967296 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }

// Card coordinates: centre 0, rim at radius 1. Each symbol i gets an ink radius R[i] (its true footprint at
// any rotation); circles of R plus the gap never meet, even with one symbol scaled up by HOVER.
const LAYOUT = { rim: 0.92, gap: 0.05, hover: 1.08, sizes: [0.5, 1.5] };
function layoutCard(keys, seed) {
  const r = rng(seed), shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const syms = shuf([...keys]), n = syms.length, [lo, hi] = LAYOUT.sizes;
  const ks = shuf(Array.from({ length: n }, (_, i) => hi - ((hi - lo) * i) / (n - 1)));
  const foot = syms.map((s) => { const f = FOOT[s]; if (!f) throw Error(`no footprint for ${s}; regenerate footprints.js`); return f; });
  const minDist = (a, b) => a + b + (LAYOUT.hover - 1) * Math.max(a, b) + LAYOUT.gap;
  let b = 0.235 * Math.sqrt(8 / n), P = null, R = null;
  for (let attempt = 0; attempt < 120 && !P; attempt++) {
    R = ks.map((k) => b * k);
    const Q = R.map((ri) => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (LAYOUT.rim - ri); return [Math.cos(a) * d, Math.sin(a) * d]; });
    for (let it = 0; it < 500; it++) {
      let moved = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const dx = Q[j][0] - Q[i][0], dy = Q[j][1] - Q[i][1], d = Math.hypot(dx, dy) || 1e-6, min = minDist(R[i], R[j]);
        if (d < min) { const push = (min - d) / 2 + 1e-4, ux = dx / d, uy = dy / d; Q[i][0] -= ux * push; Q[i][1] -= uy * push; Q[j][0] += ux * push; Q[j][1] += uy * push; moved = true; }
      }
      for (let i = 0; i < n; i++) { const d = Math.hypot(Q[i][0], Q[i][1]), lim = LAYOUT.rim - R[i]; if (d > lim) { Q[i][0] *= lim / d; Q[i][1] *= lim / d; moved = true; } }
      if (!moved) { P = Q; break; }
    }
    if (!P) b *= 0.975;
  }
  if (!P) throw Error(`no layout for seed ${seed}`);
  // x, y and d (box side) are percentages of the card's diameter; ink is the footprint radius in card radii.
  return syms.map((s, i) => ({ s, x: 50 + P[i][0] * 50, y: 50 + P[i][1] * 50, d: (R[i] / foot[i]) * 100, ink: R[i], rot: Math.round(r() * 300 - 150) }));
}
// The symbol buttons of one card, inside a .disc (a size container); `id` maps a symbol key to its data-sym value.
const symButtons = (placed, id = (s) => s) =>
  placed.map((l) => `<button class="sym" data-sym="${id(l.s)}" style="left:${l.x}%;top:${l.y}%;width:${l.d}%;height:${l.d}%;--r:${l.rot}deg;font-size:${l.d * EMOJI_EM}cqw" aria-label="symbol">${symInner(l.s)}</button>`).join("");
