// Original flat artwork: expert avatars, the bunny character, equipment icons and the dial.
(() => {
  window.AVATAR = {
    owl: '<path d="M5 6l3 2h8l3-2v9a7 7 0 0 1-14 0z"/><circle cx="9.5" cy="12" r="1.8"/><circle cx="14.5" cy="12" r="1.8"/>',
    fox: '<path d="M4 5l4 4h8l4-4v8l-8 7-8-7z"/>',
    bear: '<circle cx="6.5" cy="6.5" r="3"/><circle cx="17.5" cy="6.5" r="3"/><circle cx="12" cy="13" r="7"/>',
    hare: '<path d="M8 11V3.5a2 2 0 0 1 4 0V11M12 11V3.5a2 2 0 0 1 4 0V11"/><circle cx="12" cy="15" r="6"/>',
    cat: '<path d="M5 4l4 4h6l4-4v10a7 7 0 0 1-14 0z"/><path d="M9.5 13h.01M14.5 13h.01"/>',
  };
  window.avatarHTML = (p, cls = "") => `<span class="av ${cls}" style="--c:${p.color}"><svg viewBox="0 0 24 24" aria-hidden="true">${AVATAR[p.kind] ?? AVATAR.owl}</svg></span>`;
  // Bunny agent in sunglasses and a red suit (original drawing).
  window.BUNNY = `<svg viewBox="0 0 120 120" class="bunny" aria-hidden="true">
    <ellipse cx="60" cy="112" rx="34" ry="5" fill="#000" opacity=".12"/>
    <path d="M30 120c0-24 13-36 30-36s30 12 30 36z" fill="#e5484d"/><path d="M52 86h16l-8 14z" fill="#fff"/><circle cx="60" cy="104" r="7" fill="#fff"/><path d="M57 104l2 2 4-4" stroke="#e5484d" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M40 46C34 22 36 6 44 4s12 16 12 40" fill="#fff" stroke="#24304a" stroke-width="3"/><path d="M44 40c-2-14-1-26 2-28" stroke="#f4a7b9" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M80 46c6-24 4-40-4-42s-12 16-12 40" fill="#fff" stroke="#24304a" stroke-width="3"/><path d="M76 40c2-14 1-26-2-28" stroke="#f4a7b9" stroke-width="5" fill="none" stroke-linecap="round"/>
    <ellipse cx="60" cy="62" rx="27" ry="24" fill="#fff" stroke="#24304a" stroke-width="3"/>
    <path d="M34 55h52v3c0 7-5 11-11 11h-6c-4 0-6-3-7-6h-4c-1 3-3 6-7 6h-6c-6 0-11-4-11-11z" fill="#14171f"/><path d="M40 58l6-1M70 58l6-1" stroke="#7b8aa8" stroke-width="2" stroke-linecap="round"/>
    <path d="M52 76c4 4 12 4 16 0" stroke="#24304a" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="60" cy="72" rx="3" ry="2" fill="#f4a7b9"/></svg>`;
  // Character abilities. Add more here (art can be an <img> of the owner's photo).
  window.CHARACTERS = {
    double: { name: "Double Detector", art: BUNNY, mark: "×2", tool: "double", text: "Once per mission, on a Dual Cut, point at 2 of a teammate's wires. If either matches, the cut succeeds." },
    captain: { name: "Captain · Double Detector", art: BUNNY, mark: "×2", tool: "double", text: "The captain's card. Once per mission, on a Dual Cut, point at 2 of a teammate's wires." },
    triple: { name: "Triple Detector", icon: 3, mark: "×3", tool: "triple", text: "Once per mission, on a Dual Cut, state a value (not yellow) and point at 3 of a teammate's wires." },
    walkie: { name: "Walkie-Talkies", icon: 2, mark: "⇄", use: "walkie", text: "Once per mission, any time: swap a wire with a teammate (you each choose one)." },
    radar: { name: "General Radar", icon: 8, mark: "◎", use: "radar", text: "Once per mission, any time: name a number; everyone shows whether they hold an uncut blue wire of it." },
    xray: { name: "X or Y Ray", icon: 10, mark: "X|Y", tool: "xray", text: "Once per mission, on a Dual Cut, state 2 values from your hand for one wire." },
  };
  window.charArt = (k) => { const c = CHARACTERS[k]; if (!c) return ""; return c.art ?? `<svg viewBox="0 0 24 24" class="eqi big" aria-hidden="true">${EQUIP_ICON[c.icon]}</svg>`; };
  window.EQUIP_ICON = {
    1: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M8 10h8M8 14h8M15 8l-6 8"/>',
    2: '<rect x="3" y="7" width="7" height="13" rx="2"/><rect x="14" y="7" width="7" height="13" rx="2"/><path d="M6 7V3M17 7V3M10 12h4M5.5 11h2M16.5 11h2"/>',
    3: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4v4M5 16l3.5-2M19 16l-3.5-2"/>',
    4: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8 9h8M8 12h5"/>',
    5: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20M10 7v6M7 10h6"/>',
    6: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/><path d="M12 8v4l3 2"/>',
    7: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M19 10h2v4h-2M10 9l-2 3h4l-2 3"/>',
    8: '<path d="M3 20a9 9 0 0 1 18 0"/><path d="M7 20a5 5 0 0 1 10 0"/><path d="M12 20 18 9"/><circle cx="12" cy="20" r="1.5"/>',
    9: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    10: '<path d="M4 9h9l3-3h4v12h-4l-3-3H4z"/><path d="M7 11l2 2M9 11l-2 2"/>',
    11: '<path d="M5 9h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11h2a2 2 0 0 1 0 4h-2M8 3c0 2 2 2 2 4M12 3c0 2 2 2 2 4"/>',
    12: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M8 10h8M8 14h8"/>',
    FB: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M3 12h18M10 8V5h4v3M7 16h4"/>',
    SL: '<path d="M4 12 12 4h8v8l-8 8z"/><circle cx="16" cy="8" r="1.5"/><path d="M8 13l2-2v6"/>',
    GH: '<path d="M12 3v10M12 13c-4 0-6 3-6 5M12 13c4 0 6 3 6 5M6 18l-2-2M18 18l2-2M9 3h6"/>',
    FP: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 10l3 2-3 2M13 10l3 2-3 2"/>',
    DI: '<path d="M3 13h8l3-3h7M3 13l2 4h6M17 6l2-2M19 10l3 0M17 14l2 2"/>',
    ED: '<path d="M12 3a7 7 0 0 1 7 7H5a7 7 0 0 1 7-7zM5 10l6 9M19 10l-6 9"/><rect x="10" y="17" width="4" height="4" rx="1"/>',
  };
  window.eqIcon = (n) => `<svg viewBox="0 0 24 24" class="eqi" aria-hidden="true">${EQUIP_ICON[n] ?? ""}</svg>`;

  // Round 270° detonator dial. Wedges 5…1 then the skull; `left` = mistakes left; `start` = experts.
  const CX = 100, CY = 100, R = 80, SEG = 45, START = 225, TOP = 5;
  const P = (deg, r) => [CX + r * Math.sin(deg * Math.PI / 180), CY - r * Math.cos(deg * Math.PI / 180)];
  const segStart = (n) => START + (TOP - n) * SEG;
  window.needleDeg = (n) => segStart(n) + SEG / 2;
  const COLOURS = ["#e03131", "#f76707", "#fd7e14", "#fab005", "#94d82d", "#40c057"];
  window.dialSVG = (left, start) => {
    const wedge = (n) => {
      const a0 = segStart(n) + 1.2, a1 = segStart(n) + SEG - 1.2, [x0, y0] = P(a0, R), [x1, y1] = P(a1, R), [x2, y2] = P(a1, 30), [x3, y3] = P(a0, 30);
      return `<path class="seg ${n === left ? "cur" : n > start ? "gone" : ""}" data-n="${n}" fill="${COLOURS[n]}" d="M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} L${x2} ${y2} A30 30 0 0 0 ${x3} ${y3}Z"/>`;
    };
    const labels = Array.from({ length: TOP + 1 }, (_, n) => {
      const [x, y] = P(needleDeg(n), 58);
      return n === 0 ? `<g transform="translate(${x} ${y})" class="skull"><path d="M-8 1a8 8 0 0 1 16 0c0 3-1.6 4-2.6 5v3h-10.8v-3C-6.4 5-8 4-8 1z"/><circle cx="-3.2" cy="0" r="2"/><circle cx="3.2" cy="0" r="2"/></g>`
        : `<text x="${x}" y="${y + 5}" class="tl">${n}</text>`;
    }).join("");
    const [ax, ay] = P(150, 58), [bx, by] = P(210, 58);
    return `<svg viewBox="0 0 200 200" class="gauge-svg" aria-hidden="true">
      <circle cx="${CX}" cy="${CY}" r="${R + 12}" class="rim"/><circle cx="${CX}" cy="${CY}" r="${R + 4}" class="face"/>
      ${Array.from({ length: TOP + 1 }, (_, n) => wedge(n)).join("")}${labels}
      <path class="dir" d="M${bx} ${by} A58 58 0 0 0 ${ax} ${ay}"/><path class="dir-head" d="M${ax} ${ay} l-9 -3 l3 9z"/>
      <g class="needle" style="transform:rotate(${needleDeg(left)}deg)"><path d="M${CX - 6} ${CY} L${CX} ${CY - R + 10} L${CX + 6} ${CY}z"/></g>
      <circle cx="${CX}" cy="${CY}" r="11" class="hub"/></svg>`;
  };
})();
