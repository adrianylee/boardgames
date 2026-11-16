// Original tile icons for Ra, drawn on a 48x48 grid with currentColor.
// Colour families follow the rulebook: green pharaohs, blue river, gold, orange gods,
// cream civilisations, purple night-sky monuments, red disasters and Ra.
(() => {
  const S = 'fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"';
  const F = 'fill="currentColor"';
  window.TILES = {
    ra:        { name: "Ra", cat: "ra", g: `<circle cx="24" cy="24" r="9" ${F}/><g ${S}><path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/></g>` },
    pharaoh:   { name: "Pharaoh", cat: "pharaoh", g: `<path ${F} d="M24 5c-9 0-14 7-14 16v17h8v-9a6 6 0 0 1 12 0v9h8V21c0-9-5-16-14-16z"/><path ${F} d="M21.5 33h5v10h-5z"/>` },
    nile:      { name: "Nile", cat: "nile", g: `<g ${S}><path d="M5 19q4.75-7 9.5 0t9.5 0 9.5 0 9.5 0"/><path d="M5 31q4.75-7 9.5 0t9.5 0 9.5 0 9.5 0"/></g>` },
    flood:     { name: "Flood", cat: "flood", g: `<g ${S}><path d="M5 14q4.75-6 9.5 0t9.5 0 9.5 0 9.5 0"/><path d="M5 25q4.75-6 9.5 0t9.5 0 9.5 0 9.5 0"/><path d="M5 36q4.75-6 9.5 0t9.5 0 9.5 0 9.5 0"/></g>` },
    gold:      { name: "Gold", cat: "gold", g: `<circle cx="11" cy="24" r="7.5" ${F}/><circle cx="24" cy="24" r="7.5" ${F}/><circle cx="37" cy="24" r="7.5" ${F}/>` },
    god:       { name: "God", cat: "god", g: `<g ${S}><path d="M5 22q19-15 38 0q-19 12-38 0z"/><path d="M6 12q18-8 36 0"/><path d="M24 30v10M30 30q2 11 12 8"/></g><circle cx="24" cy="21.5" r="5" ${F}/>` },
    art:       { name: "Art", cat: "civ", g: `<path ${F} d="M18 6h12v5c0 4 7 8 7 17s-6 14-13 14-13-5-13-14 7-13 7-17z"/>` },
    religion:  { name: "Religion", cat: "civ", g: `<g ${S} stroke-width="4.4"><ellipse cx="24" cy="13" rx="6" ry="8"/><path d="M24 21v22M13 28h22"/></g>` },
    writing:   { name: "Writing", cat: "civ", g: `<g ${S}><path d="M12 8h20a4 4 0 0 1 4 4v28H16a4 4 0 0 1-4-4z"/><path d="M18 16h12M18 23h12M18 30h7"/></g>` },
    agriculture:{ name: "Agriculture", cat: "civ", g: `<g ${S}><path d="M24 44V14"/></g><g ${F}><ellipse cx="24" cy="9" rx="4" ry="6"/><ellipse cx="16" cy="18" rx="4" ry="6.5" transform="rotate(-35 16 18)"/><ellipse cx="32" cy="18" rx="4" ry="6.5" transform="rotate(35 32 18)"/><ellipse cx="16" cy="29" rx="4" ry="6.5" transform="rotate(-35 16 29)"/><ellipse cx="32" cy="29" rx="4" ry="6.5" transform="rotate(35 32 29)"/></g>` },
    astronomy: { name: "Astronomy", cat: "civ", g: `<path ${F} d="M24 5l5.3 11.6 12.7 1.4-9.5 8.6 2.7 12.4L24 32.6 12.8 39l2.7-12.4L6 18l12.7-1.4z"/>` },
    sphinx:    { name: "Sphinx", cat: "mon", g: `<path ${F} d="M4 40v-7h13v-9c0-5 3-9 8-9s8 4 8 9v2h5v7h6v7z"/><circle cx="25" cy="11" r="5" ${F}/>` },
    pyramids:  { name: "Pyramids", cat: "mon", g: `<path ${F} d="M3 40L19 11l8.5 15 3.5-6 14 20z"/>` },
    obelisks:  { name: "Obelisks", cat: "mon", g: `<path ${F} d="M10 42l2-30 4-6 4 6 2 30zM27 42l2-24 4-6 4 6 2 24z"/>` },
    statues:   { name: "Statues", cat: "mon", g: `<g ${F}><path d="M6 42V24h3v-6a5 5 0 0 1 10 0v6h3v18z"/><path d="M26 42V24h3v-6a5 5 0 0 1 10 0v6h3v18z"/><circle cx="14" cy="9" r="4"/><circle cx="34" cy="9" r="4"/></g>` },
    mortuary:  { name: "Mortuary", cat: "mon", g: `<path ${F} d="M3 42v-7h8v-7h8v-7h10v7h8v7h8v7H28V31h-8v11z"/><path ${F} d="M19 14h10v4H19z"/>` },
    shrine:    { name: "Shrine", cat: "mon", g: `<path ${F} d="M9 42V20h30v22H29V29h-10v13zM6 10h36l-3 7H9z"/>` },
    temple:    { name: "Temple", cat: "mon", g: `<path ${F} d="M3 42L7 10h11l2 15h8l2-15h11l4 32H29V31H19v11z"/>` },
    steppyramid:{ name: "Step Pyramid", cat: "mon", g: `<path ${F} d="M3 42v-8h6v-8h6v-8h6v-8h6v8h6v8h6v8h6v8z"/>` },
    funeral:   { name: "Funeral", cat: "dis", hits: "Pharaohs", g: `<path ${F} d="M24 4c7 0 10 5 10 12 0 11-4 28-10 28S14 27 14 16C14 9 17 4 24 4z"/><g fill="none" stroke="#c5281f" stroke-width="2.6"><path d="M15 22h18M17 31h14"/></g>` },
    drought:   { name: "Drought", cat: "dis", hits: "Flood, then Nile", g: `<circle cx="24" cy="15" r="8" ${F}/><g ${S}><path d="M5 34h38M13 34l5 9M27 34l-4 9M35 34l4 7"/></g>` },
    war:       { name: "War", cat: "dis", hits: "Civilization", g: `<g ${S} stroke-width="4.6"><path d="M9 9l30 30M39 9L9 39"/></g><g ${S}><path d="M7 17l10-10M41 17L31 7"/></g>` },
    earthquake:{ name: "Earthquake", cat: "dis", hits: "Monuments", g: `<g ${S} stroke-width="4"><path d="M26 3l-8 12 10 7-10 9 9 6-5 8"/></g><g ${F}><path d="M5 34h8v8H5zM35 30h8v12h-8z"/></g>` },
    trader:    { name: "Trader", cat: "trader", g: `<path ${F} d="M4 31h40l-7 11H11z"/><path ${F} d="M22 5v22H9z"/><path ${F} d="M26 11v16h12z"/>` },
  };
  window.tileGlyph = (id) => `<svg viewBox="0 0 48 48" aria-hidden="true">${TILES[id].g}</svg>`;
  // A theme may replace any tile's drawing with an image, or draw every tile with a named
  // renderer such as "diorama" (see /themes/README.md).
  const diorama = () => window.Themes?.current?.renderer === "diorama" && window.DIORAMA;
  window.tileArt = (id) => {
    const img = window.Themes?.art(id);
    if (img) return `<img src="${img}" alt="">`;
    return diorama() ? DIORAMA.svg(id) : tileGlyph(id);
  };
  window.crateArt = () => (diorama() ? DIORAMA.crate() : CRATE_SVG);
  const BOAT_SVG = `<svg viewBox="0 0 64 44" aria-hidden="true"><path fill="currentColor" d="M2 24c8 7 16 9 30 9s22-2 30-9c-1 12-10 18-30 18S3 36 2 24z"/><circle cx="32" cy="13" r="10" fill="#ffb53a"/><circle cx="32" cy="13" r="10" fill="none" stroke="#fff2b8" stroke-width="1.5"/><path d="M32 23v8" stroke="currentColor" stroke-width="3"/></svg>`;
  window.boatArt = () => (diorama() ? DIORAMA.barque() : BOAT_SVG);
  window.tileHTML = (id, extra = "", attrs = "") => {
    const t = TILES[id];
    return `<div class="tile c-${t.cat} ${extra}" ${attrs} title="${t.name}${t.hits ? " — destroys 2 " + t.hits : ""}">${tileArt(id)}<span class="tn">${t.name}</span></div>`;
  };
  window.CRATE_SVG = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="M6 14h36v26H6z"/><path fill="none" stroke="#3a2208" stroke-width="3" d="M6 14h36v26H6zM6 22h36M16 22v18M32 22v18"/><path fill="currentColor" d="M10 8h28l4 6H6z"/></svg>`;
})();
