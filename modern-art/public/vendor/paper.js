// Original folded-paper card art for Sea Salt & Paper. Each sculpture is a set of flat
// facets on a 100x100 grid; facet classes f0-f3 run from lit paper to deep fold and are
// coloured by the active theme. A theme can replace any card with an image (themes.js).
(() => {
  const P = (pts, s, extra = "") => `<polygon points="${pts}" class="f${s}" ${extra}/>`;
  const fish = P("15,50 50,25 80,50", 0) + P("15,50 80,50 50,75", 2) + P("80,50 96,32 96,68", 1) + P("45,50 62,50 52,65", 3) + '<circle cx="30" cy="46" r="2.6" class="ink"/>';
  const penguin = P("50,10 28,46 34,86 44,86 40,46", 3, 'style="fill:#2b3140"') + P("50,10 72,46 66,86 58,86 62,46", 3, 'style="fill:#1c212c"')
    + P("50,22 62,46 58,86 44,86 40,46", 0, 'style="fill:#fff"') + P("50,24 61,31 50,36", 0, 'style="fill:#f2a23a"') + P("36,86 48,86 40,94", 0, 'style="fill:#f2a23a"') + P("54,86 66,86 60,94", 0, 'style="fill:#f2a23a"');
  const G = (inner, t) => `<g transform="${t}">${inner}</g>`;
  const crabSmall = P("30,45 70,45 80,60 20,60", 0) + P("20,60 80,60 70,76 30,76", 2) + P("22,50 8,34 16,30", 1) + P("78,50 92,34 84,30", 1);
  // Seahorse C of the tangram prototypes: flat pieces of white paper facing left, no face. A short level
  // snout, the nape rounding down into an arched neck, a full chest, a small back fin and a tail of
  // triangles curling forward. Its paper keeps its own whites in every theme.
  const seahorse = (() => {
    const PAPER = ["#fdfaf2", "#ebe4d4", "#d6ccb8", "#b3a68c"], TAIL = [[[64, 62], [50, 66]], [[61, 76], [53, 76]], [[58, 88], [52, 84]], [[48, 93], [48, 86]], [[40, 88], [45, 85]]];
    const tail = TAIL.slice(1).flatMap(([o, i], k) => { const [po, pi] = TAIL[k]; return [[[po, pi, o], [1, 0][k % 2]], [[pi, i, o], [3, 2][k % 2]]]; });
    return [[[[47, 18], [54, 11], [60, 10], [58, 24], [50, 25]], 0], [[[60, 10], [66, 14], [67, 21], [58, 24]], 2], [[[60, 10], [62.5, 5], [64.5, 12]], 1], [[[48, 18.5], [41, 21], [41.5, 24.5], [50, 24]], 2],
      [[[50, 25], [58, 24], [55, 30]], 1], [[[58, 24], [67, 21], [69, 30], [60, 33]], 3], [[[55, 30], [58, 24], [60, 33], [56, 35]], 1],
      [[[56, 35], [60, 33], [69, 30], [70, 48], [64, 62], [42, 50]], 0], [[[42, 50], [64, 62], [50, 66]], 2], [[[69.5, 39], [76, 43], [68.5, 50]], 1],
      ...tail, [[[40, 88], [45, 85], [42, 81.5]], 3], [[[42, 81.5], [45, 85], [46.5, 80.5]], 0]]
      .map(([pts, s]) => P(pts.map(([x, y]) => `${+(52 + (x - 52) * 1.25).toFixed(1)},${y}`).join(" "), s, `style="fill:${PAPER[s]}"`)).join("");
  })();
  window.ART = {
    jellyfish: P("50,12 18,48 50,44", 0) + P("50,12 82,48 50,44", 1) + P("18,48 82,48 50,58", 2) + P("26,52 22,88 32,54", 3) + P("42,56 40,94 48,57", 2) + P("58,56 60,94 52,57", 3) + P("74,52 78,88 68,54", 2),
    lobster: P("50,30 42,40 50,86 58,40", 0) + P("50,30 58,40 50,86", 2) + P("42,40 22,20 30,16 46,36", 1) + P("22,20 10,8 24,10", 0) + P("58,40 78,20 70,16 54,36", 1) + P("78,20 90,8 76,10", 0)
      + P("44,86 50,96 56,86", 3) + '<path d="M46 30 34 6M54 30 66 6" class="ink" fill="none" stroke-width="1.6" stroke="currentColor"/>',
    castcrabs: G(crabSmall, "translate(2 4) scale(.5)") + G(crabSmall, "translate(48 4) scale(.5)") + G(crabSmall, "translate(25 48) scale(.5)"),
    seahorse,
    starfish: P("50,8 58,40 42,40", 0) + P("92,38 60,52 58,40", 1) + P("76,90 50,66 60,52", 0) + P("24,90 40,52 50,66", 2) + P("8,38 42,40 40,52", 1) + P("42,40 58,40 60,52 50,66 40,52", 3),
    boat: P("50,12 50,58 18,58", 0) + P("50,12 82,58 50,58", 1) + P("10,60 90,60 72,82 28,82", 2) + P("10,60 50,60 28,82", 3),
    fish,
    crab: P("22,50 8,34 16,30", 1) + P("8,34 4,20 16,22 16,30", 0) + P("78,50 92,34 84,30", 1) + P("92,34 96,20 84,22 84,30", 0)
      + P("24,72 10,86 20,68", 3) + P("76,72 90,86 80,68", 3) + P("34,75 26,92 42,76", 3) + P("66,75 74,92 58,76", 3)
      + P("30,45 70,45 80,60 20,60", 0) + P("20,60 80,60 70,76 30,76", 2) + '<circle cx="42" cy="52" r="2.4" class="ink"/><circle cx="58" cy="52" r="2.4" class="ink"/>',
    shark: P("42,39 56,12 62,44", 1) + P("85,50 98,30 92,52 98,72", 1) + P("45,60 52,82 62,62", 3) + P("5,55 40,38 85,50", 0) + P("5,55 85,50 60,67", 2) + '<circle cx="24" cy="50" r="2.4" class="ink"/>',
    swimmer: P("6,80 20,71 34,80 48,71 62,80 76,71 94,80 94,90 6,90", 3) + P("24,66 6,74 22,72", 2) + P("26,64 68,50 60,66", 0) + P("60,54 88,44 68,60", 1) + '<circle cx="76" cy="40" r="8" style="fill:#f3cfae" class="skin"/>',
    shell: P("50,86 10,46 26,22", 0) + P("50,86 26,22 50,12", 2) + P("50,86 50,12 74,22", 0) + P("50,86 74,22 90,46", 2) + P("40,86 60,86 50,96", 3),
    octopus: P("38,56 16,86 30,60", 3) + P("44,58 36,94 52,60", 2) + P("56,58 64,94 48,60", 3) + P("62,56 84,86 70,60", 2)
      + P("30,40 50,12 50,58 38,58", 0) + P("70,40 50,12 50,58 62,58", 1) + '<circle cx="43" cy="42" r="2.6" class="ink"/><circle cx="57" cy="42" r="2.6" class="ink"/>',
    penguin,
    sailor: P("28,92 50,48 72,92", 0, 'style="fill:#fff"') + P("38,66 50,48 62,66 50,78", 3) + '<circle cx="50" cy="38" r="11" style="fill:#f3cfae" class="skin"/>' + P("37,29 63,29 60,15 40,15", 0, 'style="fill:#fff"') + P("32,32 68,32 64,27 36,27", 2),
    mermaid: P("40,20 60,16 68,46 56,30", 2, 'style="fill:#d9482f"') + '<circle cx="50" cy="22" r="8" style="fill:#f3cfae" class="skin"/>' + P("42,31 58,31 55,52 45,52", 0, 'style="fill:#f3cfae"')
      + P("45,52 55,52 70,72 50,70", 1, 'style="fill:#5fd0bd"') + P("50,70 70,72 60,92 42,82", 2, 'style="fill:#2f9f92"') + P("60,92 80,97 66,80", 1, 'style="fill:#5fd0bd"') + P("60,92 46,99 52,84", 3, 'style="fill:#237a70"'),
    lighthouse: P("50,16 96,4 96,30", 0, 'style="fill:#ffe38a;opacity:.75"') + P("44,30 56,30 50,14", 3) + P("46,30 54,30 55,48 45,48", 0, 'style="fill:#fff"') + P("45,48 55,48 56,66 44,66", 2) + P("44,66 56,66 58,86 42,86", 0, 'style="fill:#fff"') + P("34,86 66,86 70,94 30,94", 3),
    shoal: G(fish, "translate(2 2) scale(.52)") + G(fish, "translate(46 22) scale(.52)") + G(fish, "translate(8 48) scale(.52)"),
    colony: G(penguin, "translate(-4 26) scale(.56)") + G(penguin, "translate(22 2) scale(.56)") + G(penguin, "translate(48 26) scale(.56)"),
    captain: '<circle cx="50" cy="16" r="7" fill="none" class="ring"/>' + P("46,22 54,22 54,84 46,84", 2) + P("32,34 68,34 68,41 32,41", 1) + P("16,60 50,92 50,78 28,58", 0) + P("84,60 50,92 50,78 72,58", 3),
  };
  // Extra Pepper pictures in the same facet language, each on its event's colour (EVENT_HUE). Shapes
  // are point lists placed with at(dx, dy, scale, mirrored); a few pieces keep their own paper colour.
  const Q = (pts, s, fill) => `<polygon points="${pts.map((p) => p.map((v) => +v.toFixed(1)).join(",")).join(" ")}" class="f${s}"${fill ? ` style="fill:${fill}"` : ""}/>`;
  const at = (dx, dy, k = 1, mirror = false) => (pts) => pts.map(([x, y]) => [dx + (mirror ? -x : x) * k, dy + y * k]);
  // A tapering strip along a spine of [x, y, width], cut into plates alternating `shades`.
  const ribbon = (spine, shades, fill) => {
    const e = spine.map(([x, y, w], i) => {
      const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / d, ty = (b[1] - a[1]) / d;
      return [[x + (ty * w) / 2, y - (tx * w) / 2], [x - (ty * w) / 2, y + (tx * w) / 2]];
    });
    return e.slice(1).map((q, i) => Q([e[i][0], q[0], q[1], e[i][1]], shades[i % shades.length], fill?.[i % fill.length])).join("");
  };
  const arc = (cx, cy, r, a0, a1, n, w0, w1) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = ((a0 + (a1 - a0) * t) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a), w0 + (w1 - w0) * t]; });
  const piece = (place, shapes) => shapes.map(([pts, s, fill]) => Q(place(pts), s, fill)).join("");
  const DOLPHIN = [[[0, 30], [18, 14], [40, 8], [56, 14], [44, 21], [20, 28]], 0], DOLPHIN_REST = [
    [[[0, 30], [20, 28], [44, 21], [50, 24], [28, 33]], 2], [[[56, 14], [64, 18], [50, 24], [44, 21]], 1], [[[30, 10], [33, -2], [42, 9]], 2],
    [[[30, 27], [33, 38], [39, 25]], 3], [[[2, 30], [-8, 20], [-3, 30]], 1], [[[2, 30], [-3, 30], [-8, 40]], 3]];
  const WAVES = (y, s = 3, fill) => Q([[4, y + 6], [18, y], [32, y + 6], [46, y], [60, y + 6], [74, y], [88, y + 6], [96, y + 3], [96, y + 14], [4, y + 14]], s, fill);
  const ROCK = (x, y, k = 1) => piece(at(x, y, k), [[[[0, 20], [8, 4], [22, 0], [34, 8], [38, 20]], 3, "#7d756b"], [[[8, 4], [22, 0], [20, 12]], 2, "#9a9186"], [[[22, 0], [34, 8], [20, 12]], 3, "#6a6259"]]);
  const BRANCH = (x, y, h, fill) => ribbon([[x, y, 5], [x - 2, y - h * 0.4, 4], [x + 3, y - h * 0.75, 3], [x + 1, y - h, 1.5]], [0, 2], fill)
    + ribbon([[x - 2, y - h * 0.4, 3], [x - h * 0.25, y - h * 0.62, 2.4], [x - h * 0.3, y - h * 0.82, 1]], [1, 3], fill)
    + ribbon([[x + 3, y - h * 0.62, 2.6], [x + h * 0.25, y - h * 0.78, 2], [x + h * 0.28, y - h * 0.95, 1]], [1, 3], fill);
  const BLADE = (x, y, h, lean) => ribbon(Array.from({ length: 6 }, (_, i) => [x + Math.sin(i * 1.3) * 3 + lean * i, y - (h * i) / 5, 6 - i]), [1, 3], ["#5f9a5a", "#3f7a45"]);
  window.EVENT_HUE = { hermit: "#27457c", sunfish: "#f6bd8c", rodeo: "#e2634a", shells: "#e8792e", kraken: "#f1c84b", tornado: "#3a3f4b",
    mermaids3: "#b9c0cc", chest: "#a58ad6", diodon: "#7cc4e8", angelfish: "#c4ab8a", dolphins: "#9ccf8e", reef: "#f0a9c0" };
  window.EV_ART = {
    dolphins: WAVES(80, 3) + piece(at(36, 14, 0.9), [DOLPHIN, ...DOLPHIN_REST]) + piece(at(62, 46, 0.8, true), [DOLPHIN, ...DOLPHIN_REST]),
    reef: BRANCH(30, 82, 58, ["#e0574a", "#b8392f"]) + BRANCH(62, 84, 70, ["#e0574a", "#b8392f"]) + BRANCH(82, 86, 40, ["#e0574a", "#b8392f"]) + ROCK(12, 72, 0.9) + ROCK(48, 76, 0.7) + ROCK(70, 78, 0.8),
    kraken: Q([[4, 84], [96, 84], [96, 96], [4, 96]], 3, "#27457c")
      + [[[18, 86, 11], [13, 72, 10], [11, 58, 8.5], [13, 44, 7], [19, 34, 5.5], [26, 32, 4], [29, 38, 3]], [[37, 86, 11], [34, 70, 10], [34, 56, 8], [37, 44, 6.5], [43, 37, 5], [48, 41, 3]]]
        .flatMap((t) => [t, t.map(([x, y, w]) => [100 - x, y, w])]).map((t) => ribbon(t, [0, 2], ["#e0574a", "#b8392f"])).join("")
      + Q([[34, 86], [42, 58], [58, 58], [66, 86]], 2, "#c94535") + Q([[42, 58], [50, 50], [58, 58], [50, 70]], 0, "#e7685a"),
    mermaids3: WAVES(84, 1) + `<g transform="translate(0 32) scale(.5)">${ART.mermaid}</g><g transform="translate(50 32) scale(.5)">${ART.mermaid}</g><g transform="translate(22 16) scale(.58)">${ART.mermaid}</g>`,
    chest: BRANCH(14, 88, 46, ["#f1c84b", "#c9a24e"]) + BRANCH(86, 88, 56, ["#f1c84b", "#c9a24e"])
      + piece(at(0, 0), [[[[20, 50], [80, 50], [78, 86], [22, 86]], 3, "#8a5a32"], [[[20, 48], [80, 48], [76, 30], [50, 24], [24, 30]], 0, "#b07a46"], [[[24, 30], [50, 24], [76, 30], [50, 36]], 1, "#e7c46a"],
        [[[32, 50], [38, 50], [38, 86], [32, 86]], 1, "#e7c46a"], [[[62, 50], [68, 50], [68, 86], [62, 86]], 1, "#e7c46a"], [[[45, 54], [55, 54], [55, 64], [45, 64]], 2, "#c9a24e"]]),
    diodon: ROCK(64, 72, 0.9) + Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 2 * Math.PI; return Q([[44 + 24 * Math.cos(a - 0.2), 48 + 22 * Math.sin(a - 0.2)], [44 + 35 * Math.cos(a), 48 + 32 * Math.sin(a)], [44 + 24 * Math.cos(a + 0.2), 48 + 22 * Math.sin(a + 0.2)]], 2, "#d6a83a"); }).join("")
      + Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * 2 * Math.PI, b = ((i + 1) / 8) * 2 * Math.PI; return Q([[42, 46], [44 + 26 * Math.cos(a), 48 + 24 * Math.sin(a)], [44 + 26 * Math.cos(b), 48 + 24 * Math.sin(b)]], i % 2, i < 4 ? "#f6dc7a" : "#f1c84b"); }).join("")
      + Q([[68, 44], [84, 36], [82, 60], [68, 54]], 2, "#d6a83a"),
    shells: ROCK(4, 62, 1.1) + ROCK(52, 66, 1.1) + `<g transform="translate(6 18) scale(.46)">${ART.shell}</g><g transform="translate(54 24) scale(.42)">${ART.shell}</g>` + BLADE(88, 92, 44, 1),
    hermit: ROCK(20, 74, 1.6) + `<g transform="translate(30 6) scale(.6)">${ART.shell}</g><g transform="translate(14 40) scale(.44)">${ART.crab}</g>` + BLADE(10, 94, 40, -1) + BLADE(90, 94, 34, 1),
    angelfish: BLADE(12, 96, 66, 0.6) + BLADE(24, 96, 48, -0.6) + BLADE(84, 96, 62, -0.6)
      + piece(at(0, 0), [[[[52, 8], [62, 34], [44, 36]], 1], [[[52, 92], [62, 64], [44, 62]], 3], [[[24, 50], [50, 30], [74, 50]], 0], [[[24, 50], [74, 50], [50, 70]], 2],
        [[[44, 34], [50, 30], [52, 68], [46, 66]], 3], [[[74, 50], [88, 38], [88, 62]], 1]]),
    rodeo: `<g transform="translate(36 18) scale(.6)">${ART.shark}</g><g transform="translate(0 20) scale(.62)">${ART.swimmer}</g>` + WAVES(78, 3, "#27457c") + WAVES(86, 2, "#3f68a8"),
    sunfish: ROCK(58, 80, 1) + piece(at(0, 0), [[[[50, 31], [57, 6], [66, 35]], 1], [[[50, 69], [57, 94], [66, 65]], 3], [[[68, 38], [80, 40], [80, 60], [68, 62]], 1], [[[22, 50], [30, 35], [48, 29], [66, 34], [71, 50]], 0], [[[22, 50], [71, 50], [66, 66], [48, 71], [30, 65]], 2], [[[38, 48], [48, 42], [46, 55]], 3]]),
    tornado: Array.from({ length: 8 }, (_, i) => { const y = 8 + i * 10, w = 70 - i * 7.5, x = 50 + Math.sin(i * 0.9) * 6; return Q([[x - w / 2, y], [x + w / 2, y + 2], [x + w / 2 - 3, y + 9], [x - w / 2 + 3, y + 8]], i % 2 ? 1 : 0); }).join("")
      + Q([[12, 30], [18, 26], [17, 33]], 2) + Q([[82, 52], [90, 50], [86, 57]], 2) + Q([[20, 68], [26, 70], [21, 74]], 3) + WAVES(86, 3),
  };
  window.CARD_INFO = {
    crab: ["Crab", "Duo", "Pair: 1 point. Play two to search one discard pile and take any card."],
    boat: ["Boat", "Duo", "Pair: 1 point. Play two to take another turn."],
    fish: ["Fish", "Duo", "Pair: 1 point. Play two to add the top card of the deck to your hand."],
    swimmer: ["Swimmer", "Duo", "With a shark: 1 point. Play both to steal a random card from an opponent."],
    shark: ["Shark", "Duo", "With a swimmer: 1 point. Play both to steal a random card from an opponent."],
    shell: ["Shell", "Collect", "0 / 2 / 4 / 6 / 8 / 10 points for 1–6 shells."],
    octopus: ["Octopus", "Collect", "0 / 3 / 6 / 9 / 12 points for 1–5 octopuses."],
    penguin: ["Penguin", "Collect", "1 / 3 / 5 points for 1–3 penguins."],
    sailor: ["Sailor", "Collect", "0 / 5 points for 1–2 sailors."],
    lighthouse: ["Lighthouse", "×Boat", "1 point per boat."],
    shoal: ["Shoal of fish", "×Fish", "1 point per fish."],
    colony: ["Penguin colony", "×Penguin", "2 points per penguin."],
    captain: ["Captain", "×Sailor", "3 points per sailor."],
    jellyfish: ["Jellyfish", "Duo", "With a swimmer: 1 point. Play both to sting: on their next turn, opponents may only draw the top card of the deck."],
    lobster: ["Lobster", "Duo", "With a crab: 1 point. Play both to look at the top 5 cards of the deck, keep one and shuffle the rest back."],
    castcrabs: ["Cast of crabs", "×Crab", "1 point per crab. Not a crab itself."],
    seahorse: ["Seahorse", "Special", "Stands in for a missing octopus, shell, penguin or sailor in a collection you have started (never above its maximum)."],
    starfish: ["Starfish", "Trio", "Play with a duo as a trio: +2 points (3 in all), but the duo's effect is cancelled."],
    mermaid: ["Mermaid", "Mermaid", "1 point per card of your largest colour (2nd mermaid: second largest…). All four win the game."],
  };
  window.COLORS = { navy: ["#27457c", "Dark blue"], sky: ["#7cc4e8", "Light blue"], black: ["#3a3f4b", "Black"], yellow: ["#f1c84b", "Yellow"], green: ["#9ccf8e", "Green"],
    purple: ["#a58ad6", "Purple"], grey: ["#b9c0cc", "Grey"], lorange: ["#f6bd8c", "Light orange"], orange: ["#e8792e", "Orange"], pink: ["#f0a9c0", "Pink"], white: ["#f6f3ea", "White"] };
  // The box a model's shapes cover on its 100x100 square (polygons, circles, ink lines, nested
  // translate-and-scale groups), so a card can centre the model itself rather than its square.
  window.artBox = (str) => {
    const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${str}</svg>`, "image/svg+xml"), b = [Infinity, Infinity, -Infinity, -Infinity];
    const add = ([dx, dy, k], x, y, r = 0) => { const X = dx + x * k, Y = dy + y * k; b[0] = Math.min(b[0], X - r * k); b[1] = Math.min(b[1], Y - r * k); b[2] = Math.max(b[2], X + r * k); b[3] = Math.max(b[3], Y + r * k); };
    const walk = (node, T) => {
      for (const el of node.children) {
        const nums = (s) => s.trim().split(/[\s,]+/).map(Number), pairs = (n) => { for (let i = 0; i < n.length; i += 2) add(T, n[i], n[i + 1]); };
        if (el.tagName === "g") { const [, x, y, k] = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)\s*scale\(([-\d.]+)\)/.exec(el.getAttribute("transform")); walk(el, [T[0] + x * T[2], T[1] + y * T[2], T[2] * k]); }
        else if (el.tagName === "polygon") pairs(nums(el.getAttribute("points")));
        else if (el.tagName === "circle") add(T, +el.getAttribute("cx"), +el.getAttribute("cy"), +el.getAttribute("r"));
        else if (el.tagName === "path") el.getAttribute("d").split("M").filter((s) => s.trim()).forEach((s) => pairs(nums(s)));
      }
    };
    walk(doc.documentElement, [0, 0, 1]);
    return b;
  };
  // Craft Table cards centre the model's own box in the svg; the card's padding (style.css) centres the svg
  // on the art area between the badge row and the name.
  const viewBoxes = {};
  const centredViewBox = (t) => viewBoxes[t] ??= (([x0, y0, x1, y1]) => `${+((x0 + x1) / 2 - 50).toFixed(2)} ${+((y0 + y1) / 2 - 50).toFixed(2)} 100 100`)(artBox(ART[t]));
  window.cardHTML = (c, extra = "", attrs = "") => {
    const kit = window.Themes?.kit();
    if (kit?.card) return kit.card(c, extra, attrs);
    const [name, role] = CARD_INFO[c.t], [hex, colorName] = COLORS[c.c], img = window.Themes?.art(c.t);
    const art = img ? `<img class="orig" src="${img}" alt="">` : `<svg viewBox="${centredViewBox(c.t)}" class="orig" aria-hidden="true">${ART[c.t]}</svg>`;
    return `<div class="card ${extra}" data-id="${c.id}" data-t="${c.t}" data-c="${c.c}" style="--c:${hex}" ${attrs} aria-label="${name}, ${colorName}">
      <span class="corner">${role}</span><span class="dot" title="${colorName}"></span>${art}<span class="cname">${name}</span></div>`;
  };
  // Shrink a card name until its text fits its card (fonts and long names vary). The text is
  // measured with a Range: the .cname box itself spans the whole card, so its own width says
  // nothing about the name.
  const textWidth = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().width; };
  window.fitNames = (root = document) => {
    root.querySelectorAll(".card .cname").forEach((n) => {
      const key = `${n.textContent}|${n.parentElement.clientWidth}|${document.documentElement.dataset.theme}`;
      if (n.dataset.fit === key || !n.getClientRects().length) return;
      n.style.fontSize = "";
      const max = n.parentElement.clientWidth - 12; let s = parseFloat(getComputedStyle(n).fontSize);
      while (textWidth(n) > max && s > 8) { s -= 0.5; n.style.fontSize = s + "px"; }
      n.dataset.fit = key;
    });
  };
  document.fonts?.ready.then(() => window.fitNames());
  // Extra Pepper event card.
  const EV_ICON = { duo: '<path d="M6 7h5v10H6zM13 7h5v10h-5z"/>', points: '<circle cx="12" cy="12" r="7"/><path d="M12 8v8M8 12h8"/>', rule: '<path d="M6 4h12v16H6z"/><path d="M9 9h6M9 13h6"/>', new: '<path d="M12 4v16M4 12h16"/>' };
  // Event card: rule badge and keeper on top, a picture, the name at the bottom; the text is in the hover popup.
  window.EVENT_KIND = { duo: "Duo effect", points: "Points", rule: "Rule change", new: "New rule" };
  const TROPHY = '<path d="M7 4h10v4a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4v3h-4z"/>';
  const eventPic = (key) => window.Themes?.kit()?.eventPic?.(key) ?? `<svg viewBox="0 0 100 100" class="evpic" aria-hidden="true">${EV_ART[key]}</svg>`;
  const eventV2 = (key, info, cls) => `<div class="evcard ev2 ev-${info.group} ${cls}" data-ev="${key}" style="--c:${EVENT_HUE[key]}" aria-label="${info.name}. ${EVENT_KIND[info.group]}: ${info.text} Kept by the player with the ${info.award} points.">`
    + `<span class="evtop"><span class="evkind"><svg viewBox="0 0 24 24" aria-hidden="true">${EV_ICON[info.group]}</svg>${EVENT_KIND[info.group]}</span>`
    + `<i class="award ${info.award}"><svg viewBox="0 0 24 24" aria-hidden="true">${TROPHY}</svg><b>${info.award === "most" ? "▲" : "▼"}</b><span>${info.award === "most" ? "Most" : "Fewest"}</span></i></span>`
    + `<span class="evpicbox">${eventPic(key)}</span><b class="evname">${info.name}</b></div>`;
  window.eventHTML = eventV2;
  window.backHTML = (n, cls = "") => Array.from({ length: n }, (_, i) => `<span class="back ${cls}" style="--i:${i};--n:${n}"></span>`).join("");
})();
