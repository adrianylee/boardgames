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
  window.ART = {
    jellyfish: P("50,12 18,48 50,44", 0) + P("50,12 82,48 50,44", 1) + P("18,48 82,48 50,58", 2) + P("26,52 22,88 32,54", 3) + P("42,56 40,94 48,57", 2) + P("58,56 60,94 52,57", 3) + P("74,52 78,88 68,54", 2),
    lobster: P("50,30 42,40 50,86 58,40", 0) + P("50,30 58,40 50,86", 2) + P("42,40 22,20 30,16 46,36", 1) + P("22,20 10,8 24,10", 0) + P("58,40 78,20 70,16 54,36", 1) + P("78,20 90,8 76,10", 0)
      + P("44,86 50,96 56,86", 3) + '<path d="M46 30 34 6M54 30 66 6" class="ink" fill="none" stroke-width="1.6" stroke="currentColor"/>',
    castcrabs: G(crabSmall, "translate(2 4) scale(.5)") + G(crabSmall, "translate(48 4) scale(.5)") + G(crabSmall, "translate(25 48) scale(.5)"),
    seahorse: P("46,14 62,12 64,24 52,26", 0) + P("52,26 64,24 66,44 54,50", 1) + P("54,50 66,44 62,66 48,64", 0) + P("48,64 62,66 52,84 42,76", 2) + P("42,76 52,84 40,92 34,84", 3) + P("46,14 38,18 46,22", 2) + P("56,32 70,36 64,44", 3),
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
  window.cardHTML = (c, extra = "", attrs = "") => {
    const kit = window.Themes?.kit();
    if (kit?.card) return kit.card(c, extra, attrs);
    const [name, role] = CARD_INFO[c.t], [hex, colorName] = COLORS[c.c], img = window.Themes?.art(c.t);
    const art = img ? `<img class="orig" src="${img}" alt="">` : `<svg viewBox="0 0 100 100" class="orig" aria-hidden="true">${ART[c.t]}</svg>`;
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
  window.eventHTML = (key, info, cls = "", extra = "") => `<div class="evcard ev-${info.group} ${cls}" title="${info.text}"><span class="evtop"><svg viewBox="0 0 24 24" aria-hidden="true">${EV_ICON[info.group]}</svg><span>${info.group === "duo" ? "Duo effect" : info.group === "points" ? "Points" : info.group === "rule" ? "Rule" : "New rule"}</span>
    <i class="award ${info.award}" title="Kept by the player with the ${info.award} points">${info.award === "most" ? "▲ most" : "▼ fewest"}</i></span><b>${info.name}</b><p>${info.text}</p>${extra}${window.Themes?.kit()?.eventArt?.(key, info.group) ?? ""}</div>`;
  window.backHTML = (n, cls = "") => Array.from({ length: n }, (_, i) => `<span class="back ${cls}" style="--i:${i};--n:${n}"></span>`).join("");
})();
