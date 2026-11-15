// Original glazed-tile motifs for Azul (not the published artwork). Each is drawn on a 40x40 grid
// in two tones over the tile's base colour, which comes from CSS (--tc / --t2 / --t3).
(() => {
  const corners = '<path class="t3" d="M2 2h7L2 9zM38 2v7l-7-7zM2 38v-7l7 7zM38 38h-7l7-7z"/>';
  const MOTIF = {
    // cobalt: eight-point star with a pearl centre
    blue: corners + '<path class="t2" d="M20 4l4.200 9.800L34 9.900l-3.900 9.800L36 20l-5.900 .300 3.900 9.800-9.800-3.900L20 36l-4.200-9.800L6 30.100l3.900-9.800L4 20l5.900-.300L6 9.900l9.800 3.900z"/><circle class="t3" cx="20" cy="20" r="4.200"/>',
    // saffron: sunflower
    yellow: corners + '<g class="t2"><ellipse cx="20" cy="9.500" rx="3.400" ry="6"/><ellipse cx="20" cy="30.500" rx="3.400" ry="6"/><ellipse cx="9.500" cy="20" rx="6" ry="3.400"/><ellipse cx="30.500" cy="20" rx="6" ry="3.400"/><ellipse cx="12.600" cy="12.600" rx="3.200" ry="5.400" transform="rotate(-45 12.600 12.600)"/><ellipse cx="27.400" cy="27.400" rx="3.200" ry="5.400" transform="rotate(-45 27.400 27.400)"/><ellipse cx="27.400" cy="12.600" rx="3.200" ry="5.400" transform="rotate(45 27.400 12.600)"/><ellipse cx="12.600" cy="27.400" rx="3.200" ry="5.400" transform="rotate(45 12.600 27.400)"/></g><circle class="t3" cx="20" cy="20" r="5"/>',
    // vermilion: cross with a lattice
    red: '<path class="t2" d="M16 3h8v13h13v8H24v13h-8V24H3v-8h13z"/><path class="t3" d="M20 12l8 8-8 8-8-8z"/><g class="t2"><circle cx="8" cy="8" r="3"/><circle cx="32" cy="8" r="3"/><circle cx="8" cy="32" r="3"/><circle cx="32" cy="32" r="3"/></g>',
    // charcoal: quatrefoil ring
    black: corners + '<g class="t2"><circle cx="20" cy="11" r="7"/><circle cx="20" cy="29" r="7"/><circle cx="11" cy="20" r="7"/><circle cx="29" cy="20" r="7"/></g><circle class="tb" cx="20" cy="20" r="7.500"/><circle class="t3" cx="20" cy="20" r="3.500"/>',
    // turquoise: woven diamonds
    teal: '<path class="t2" d="M20 2l18 18-18 18L2 20z"/><path class="tb" d="M20 8.500L31.500 20 20 31.500 8.500 20z"/><path class="t3" d="M20 14l6 6-6 6-6-6z"/><g class="t2"><path d="M2 2h6L2 8zM38 2v6l-6-6zM2 38v-6l6 6zM38 38h-6l6-6z"/></g>',
  };
  window.COLORS = ["blue", "yellow", "red", "black", "teal"];
  window.COLOR_NAME = { blue: "blue", yellow: "yellow", red: "red", black: "black", teal: "turquoise" };
  window.tileHTML = (c, cls = "", attrs = "") => `<span class="tl c-${c} ${cls}" data-c="${c}" ${attrs}><svg viewBox="0 0 40 40" aria-hidden="true">${MOTIF[c]}</svg></span>`;
  window.FIRST_HTML = '<span class="tl first" title="First player next round">1</span>';
})();
