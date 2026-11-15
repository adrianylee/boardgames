// Prototype D — C's layout with A's drafting-sheet visuals. Static mock of one mission in progress.
(() => {
  const cut = (v) => ({ cut: v }), info = (v) => ({ info: v }), H = 0;
  const ICON = {
    fox: '<path d="M4 5l4 4h8l4-4v8l-8 7-8-7z"/>', bear: '<circle cx="6.5" cy="6.5" r="3"/><circle cx="17.5" cy="6.5" r="3"/><circle cx="12" cy="13" r="7"/>',
    hare: '<path d="M8 11V3.5a2 2 0 0 1 4 0V11M12 11V3.5a2 2 0 0 1 4 0V11"/><circle cx="12" cy="15" r="6"/>', owl: '<path d="M5 6l3 2h8l3-2v9a7 7 0 0 1-14 0z"/><circle cx="9.5" cy="12" r="1.8"/><circle cx="14.5" cy="12" r="1.8"/>',
  };
  const mates = [
    { char: { id: "double", used: false }, name: "Juno", kind: "fox", color: "#e8590c", tiles: [cut(1), H, H, info(4), H, cut(6), H, H, H, cut(12)] },
    { char: { id: "double", used: true }, name: "Bram", kind: "bear", color: "#2f6df6", tiles: [H, cut(2), H, H, cut(6), H, info("Y"), H, cut(11), H] },
    { char: { id: "double", used: false }, name: "Pip", kind: "hare", color: "#8b5cf6", tiles: [H, H, cut(3), H, H, H, cut(9), cut(9), H, H] },
  ];
  const mine = [cut(1), 2, "Y", 3, 4, 4, cut(6), 7, 9, 9, 11, "R"];
  // Original flat bunny agent in sunglasses and a red suit.
  const BUNNY = `<svg viewBox="0 0 120 120" class="bunny" aria-hidden="true">
    <ellipse cx="60" cy="112" rx="34" ry="5" fill="#000" opacity=".12"/>
    <path d="M30 120c0-24 13-36 30-36s30 12 30 36z" fill="#e5484d"/><path d="M52 86h16l-8 14z" fill="#fff"/><circle cx="60" cy="104" r="7" fill="#fff"/><path d="M57 104l2 2 4-4" stroke="#e5484d" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M40 46C34 22 36 6 44 4s12 16 12 40" fill="#fff" stroke="#24304a" stroke-width="3"/><path d="M44 40c-2-14-1-26 2-28" stroke="#f4a7b9" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M80 46c6-24 4-40-4-42s-12 16-12 40" fill="#fff" stroke="#24304a" stroke-width="3"/><path d="M76 40c2-14 1-26-2-28" stroke="#f4a7b9" stroke-width="5" fill="none" stroke-linecap="round"/>
    <ellipse cx="60" cy="62" rx="27" ry="24" fill="#fff" stroke="#24304a" stroke-width="3"/>
    <path d="M34 55h52v3c0 7-5 11-11 11h-6c-4 0-6-3-7-6h-4c-1 3-3 6-7 6h-6c-6 0-11-4-11-11z" fill="#14171f"/><path d="M40 58l6-1M70 58l6-1" stroke="#7b8aa8" stroke-width="2" stroke-linecap="round"/>
    <path d="M52 76c4 4 12 4 16 0" stroke="#24304a" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="60" cy="72" rx="3" ry="2" fill="#f4a7b9"/></svg>`;
  const CHARACTERS = {
    double: { name: "Double Detector", art: BUNNY, text: "Once per mission, on a dual cut, point at 2 of a teammate's wires. If either matches, the cut succeeds." },
  };
  const myChar = { id: "double", used: false };
  const charCard = (c) => { const ch = CHARACTERS[c.id]; return `<aside class="charcard ${c.used ? "used" : ""}" aria-label="Your character: ${ch.name}">
    <small>Your ability</small><div class="char-art">${ch.art}<span class="x2">×2</span></div><b>${ch.name}</b><p>${ch.text}</p>
    <button class="use" type="button" ${c.used ? "disabled" : ""}>${c.used ? "Used this mission" : "Use on this cut"}</button></aside>`; };
  const charBadge = (c) => { const ch = CHARACTERS[c.id]; return `<span class="charbadge ${c.used ? "used" : ""}" title="${ch.name}${c.used ? " (used)" : " (ready)"}">${ch.art}<em>${c.used ? "used" : "×2"}</em></span>`; };

  // The 12 equipment cards, as remembered from the published game (numbers = the value that unlocks them).
  // Simple 24×24 line icons, drawn for this table.
  const EQUIP = [
    [1, "Label ≠", "Place a ≠ token between two adjacent wires in your stand that have different values.", '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M8 10h8M8 14h8M15 8l-6 8"/>'],
    [2, "Walkie-talkies", "Swap one of your wires with one of a teammate's. Both stands are re-sorted.", '<rect x="3" y="7" width="7" height="13" rx="2"/><rect x="14" y="7" width="7" height="13" rx="2"/><path d="M6 7V3M17 7V3M10 12h4M5.5 11h2M16.5 11h2"/>'],
    [3, "Triple detector", "Dual cut by pointing at 3 of a teammate's wires: it succeeds if any of them matches.", '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4v4M5 16l3.5-2M19 16l-3.5-2"/>'],
    [4, "Post-it", "Put an info token in front of one of your own blue wires, showing its value to everyone.", '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8 9h8M8 12h5"/>'],
    [5, "Super detector", "Dual cut by pointing at a teammate's whole stand: it succeeds if any wire matches.", '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20M10 7v6M7 10h6"/>'],
    [6, "Rewinder", "Turn the detonator dial back one space.", '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/><path d="M12 8v4l3 2"/>'],
    [7, "Emergency batteries", "Recharge one or two used character abilities (flip their cards face up).", '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M19 10h2v4h-2M10 9l-2 3h4l-2 3"/>'],
    [8, "General radar", "Name a value: every teammate says whether they still have a wire of that value.", '<path d="M3 20a9 9 0 0 1 18 0"/><path d="M7 20a5 5 0 0 1 10 0"/><path d="M12 20 18 9"/><circle cx="12" cy="20" r="1.5"/>'],
    [9, "Stabilizer", "Use before a dual cut: if it fails, the dial does not move and a red wire does not explode.", '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>'],
    [10, "X or Y ray", "Dual cut naming two values for one wire: it succeeds if it is either value.", '<path d="M4 9h9l3-3h4v12h-4l-3-3H4z"/><path d="M7 11l2 2M9 11l-2 2"/>'],
    [11, "Coffee mug", "Skip your turn and choose which teammate plays next.", '<path d="M5 9h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11h2a2 2 0 0 1 0 4h-2M8 3c0 2 2 2 2 4M12 3c0 2 2 2 2 4"/>'],
    [12, "Label =", "Place an = token between two adjacent wires in your stand that have the same value.", '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M8 10h8M8 14h8"/>'],
  ];
  const ICO = (path, cls = "") => `<svg viewBox="0 0 24 24" class="eqi ${cls}" aria-hidden="true">${path}</svg>`;
  const inPlay = [[1, "used"], [2, "ready"], [6, "ready"], [9, "locked"], [11, "locked"]];
  const equipment = inPlay.map(([n, s]) => { const e = EQUIP.find((x) => x[0] === n); return [e[1], n, s, e[2], e[3]]; });
  const MISTAKES = 5; let left = 3; // the dial counts down remaining mistakes
  const avatar = (p, cls = "") => `<span class="av ${cls}" style="--c:${p.color}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[p.kind]}</svg></span>`;
  const wire = (t, open) => {
    if (t && t.cut != null) return `<span class="w cut" title="Cut"><b>${t.cut === "Y" ? "" : t.cut}</b></span>`;
    const v = open ? t : null, cls = v === "Y" ? "yel" : v === "R" ? "red" : "";
    const tag = t && t.info != null ? `<em class="tag">${t.info === "Y" ? '<i class="ydot"></i>' : t.info}</em>` : "";
    return `<span class="w ${open ? "open " + cls : "back"}" ${open || !t ? 'tabindex="0"' : ""}>${open && !cls ? `<b>${v}</b>` : ""}${cls ? "<i class='core'></i>" : ""}${tag}</span>`;
  };
  const lane = (p) => `<div class="mate" style="--c:${p.color}">${avatar(p)}<div class="mh"><b>${p.name}</b><small>${p.tiles.filter((t) => !t || t.cut == null).length} wires left</small></div><div class="stand">${p.tiles.map((t) => wire(t, false)).join("")}</div>${charBadge(p.char)}</div>`;

  // Gauge: a round 270° dial like the board's. Segments run clockwise from bottom-left (5 mistakes left)
  // to the skull at about four o'clock; the empty bottom quarter shows the direction of travel.
  const CX = 100, CY = 100, R = 80, SEG = 45, START = 225; // compass degrees, clockwise from 12 o'clock
  const P = (deg, r) => [CX + r * Math.sin(deg * Math.PI / 180), CY - r * Math.cos(deg * Math.PI / 180)];
  const segStart = (n) => START + (MISTAKES - n) * SEG; // n = mistakes left, 0 = skull
  const needleDeg = (n) => segStart(n) + SEG / 2;
  const COLOURS = ["#e03131", "#f76707", "#fd7e14", "#fab005", "#94d82d", "#40c057"]; // index = mistakes left
  function wedge(n) {
    const a0 = segStart(n) + 1.2, a1 = segStart(n) + SEG - 1.2, [x0, y0] = P(a0, R), [x1, y1] = P(a1, R), [x2, y2] = P(a1, 30), [x3, y3] = P(a0, 30);
    return `<path class="seg ${n === left ? "cur" : ""}" fill="${COLOURS[n]}" d="M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} L${x2} ${y2} A30 30 0 0 0 ${x3} ${y3}Z"/>`;
  }
  function gauge() {
    const labels = Array.from({ length: MISTAKES + 1 }, (_, n) => {
      const [x, y] = P(needleDeg(n), 58);
      return n === 0 ? `<g transform="translate(${x} ${y})" class="skull"><path d="M-8 1a8 8 0 0 1 16 0c0 3-1.6 4-2.6 5v3h-10.8v-3C-6.4 5-8 4-8 1z"/><circle cx="-3.2" cy="0" r="2"/><circle cx="3.2" cy="0" r="2"/></g>`
        : `<text x="${x}" y="${y + 5}" class="tl">${n}</text>`;
    }).join("");
    const [ax, ay] = P(150, 58), [bx, by] = P(210, 58);
    return `<svg viewBox="0 0 200 200" class="gauge-svg" aria-hidden="true">
      <circle cx="${CX}" cy="${CY}" r="${R + 12}" class="rim"/><circle cx="${CX}" cy="${CY}" r="${R + 4}" class="face"/>
      ${Array.from({ length: MISTAKES + 1 }, (_, n) => wedge(n)).join("")}${labels}
      <path class="dir" d="M${bx} ${by} A58 58 0 0 0 ${ax} ${ay}"/><path class="dir-head" d="M${ax} ${ay} l-9 -3 l3 9z"/>
      <g class="needle" style="transform:rotate(${needleDeg(left)}deg)"><path d="M${CX - 6} ${CY} L${CX} ${CY - R + 10} L${CX + 6} ${CY}z"/></g>
      <circle cx="${CX}" cy="${CY}" r="11" class="hub"/></svg>`;
  }
  const dial = () => `<div class="gauge ${left <= 1 ? "danger" : ""}" id="gauge" role="img" aria-label="Detonator: ${left} mistakes left">${gauge()}
    <div class="g-read"><b id="gLeft">${left}</b> <span>mistake${left === 1 ? "" : "s"} left</span></div>
    <button class="mini" id="tickBtn" type="button">Demo: wrong cut</button></div>`;

  const track = Array.from({ length: 12 }, (_, k) => {
    const n = k + 1, done = n === 6, mk = n === 2 || n === 3 || n === 9 ? '<i class="mk" title="A yellow wire may be here"><i class="yd"></i></i>' : n === 5 ? '<i class="mk" title="A red wire is here"><i class="rd"></i></i>' : "";
    return `<span class="n ${done ? "done" : ""}">${n}${mk}</span>`;
  }).join("");

  document.getElementById("app").innerHTML = `
  <header class="hud"><div class="logo">BOMB <b>BUSTERS</b></div><span class="chip">Room KBZT</span>
    <div class="hud-r"><button class="ib" aria-label="Music">♪</button><button class="ib" aria-label="Settings">⚙</button></div></header>
  <aside class="panel">
    <div class="now"><small>Your turn</small><b>Pick one of your wires, then point at a teammate's wire.</b></div>
    <div class="acts"><button class="act on"><b>Dual cut</b><small>your wire + a teammate's</small></button><button class="act"><b>Solo cut</b><small>last 2 or 4 of a value</small></button><button class="act" disabled><b>Reveal reds</b><small>only reds left</small></button></div>
    <div class="guess"><small>Juno's 5th wire is a…</small><div class="nums">${Array.from({ length: 12 }, (_, k) => `<button class="${k === 3 ? "sel" : ""}">${k + 1}</button>`).join("")}<button class="yb" aria-label="Yellow"></button></div><button class="cta">Cut the 4s</button></div>
    <ul class="log"><li style="--c:#8b5cf6"><b>Pip</b> solo-cut the last two 9s.</li><li style="--c:#2f6df6"><b>Bram</b> guessed 5 on Juno's wire. It was a 4. Detonator −1.</li><li style="--c:#e8590c"><b>Juno</b> used Label ≠.</li><li>Rewinder (6) is ready.</li></ul>
  </aside>
  <main class="sheet">
    <section class="board">
      <div class="mission">
        <small>Mission 8 · Final Exam</small>
        <div class="reqs">
          <span class="req"><i class="rw blue"></i><b>48</b> blue <em>1–12, four of each</em></span>
          <span class="req"><i class="rw red"></i><b>1</b> red <em>known</em></span>
          <span class="req"><i class="rw yel"></i><b>2 of 3</b> yellow <em>one set aside unseen</em></span>
          <span class="req total"><b>51</b> wires dealt · <b>${MISTAKES}</b> mistakes allowed</span>
        </div>
      </div>
      ${dial()}
      <div class="track-wrap"><small>Wire tracker</small><div class="track">${track}</div></div>
      <div class="equip-wrap"><small>Equipment</small><div class="equip">${equipment.map(([n, v, s, d, ic]) => `<div class="eq ${s}" title="${d}"><i>${v}</i>${ICO(ic)}<b>${n}</b><small>${s === "used" ? "used" : s === "ready" ? "ready to use" : `after two ${v}s`}</small></div>`).join("")}</div></div>
    </section>
    <section class="mates">${mates.map(lane).join("")}</section>
    <section class="handrow"><section class="hand"><div class="hand-h">${avatar({ kind: "owl", color: "#e5484d" })}<b>Your stand</b><span>Captain · only you can see these</span></div><div class="stand mine">${mine.map((t) => wire(t, true)).join("")}</div></section>${charCard(myChar)}</section>
    <details class="guide"><summary>All equipment <small>tap to open the full list</small></summary>
      <div class="guide-grid">${EQUIP.map(([n, name, text, ic]) => `<div class="gi"><span class="gico">${ICO(ic)}<i>${n}</i></span><div><b>${name}</b><span>${text}</span></div></div>`).join("")}</div></details>
  </main>`;

  // Ticking: each failed cut drops the needle one step with a jolt, a flash and a beep.
  let audio;
  function beep() { try { audio ??= new AudioContext(); const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.type = "square"; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.25); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.32); } catch {} }
  function tick() {
    left = left > 0 ? left - 1 : MISTAKES;
    const g = document.getElementById("gauge");
    g.querySelector(".needle").style.transform = `rotate(${needleDeg(left)}deg)`;
    g.querySelectorAll(".seg").forEach((s, n) => s.classList.toggle("cur", n === left));
    document.getElementById("gLeft").textContent = left;
    g.querySelector(".g-read span").textContent = `mistake${left === 1 ? "" : "s"} left`;
    g.setAttribute("aria-label", `Detonator: ${left} mistakes left`);
    g.classList.toggle("danger", left <= 1);
    g.classList.remove("ticked"); void g.offsetWidth; g.classList.add("ticked");
    beep();
  }
  document.getElementById("tickBtn").onclick = tick;
  // Idle tremor so the needle feels alive.
  document.addEventListener("click", (e) => {
    const w = e.target.closest(".w.open, .w.back"); if (w) { const grp = w.classList.contains("open") ? ".w.open" : ".w.back"; document.querySelectorAll(grp + ".sel").forEach((x) => x.classList.remove("sel")); w.classList.add("sel"); }
    const n = e.target.closest(".nums button"); if (n) { document.querySelectorAll(".nums .sel").forEach((x) => x.classList.remove("sel")); n.classList.add("sel"); }
  });
})();
