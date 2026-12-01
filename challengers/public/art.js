// Original procedural card art: SVG critters and canvas card faces (shared by the 3D table and the 2D panels).
function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
// ---------- critter art (original, procedural SVG) ----------
// style: { stroke, sw, flat, shade } ; returns an SVG string in a 100x100 box.
export function critter(card, style = {}) {
  const col = card.color || '#888';
  const ink = style.stroke || '#1d1b26';
  const sw = style.sw ?? 3;
  const h = hash(card.name);
  const skin = style.mono ? col : pick(['#ffd7b5', '#f2b88f', '#c98d63', '#8d5b3f', '#ffe3c8'], h);
  const fur = style.mono ? col : shade(col, (h % 5 - 2) * 8);
  const eye = `<circle cx="40" cy="48" r="4.5" fill="${ink}"/><circle cx="60" cy="48" r="4.5" fill="${ink}"/><circle cx="41.5" cy="46.5" r="1.5" fill="#fff"/><circle cx="61.5" cy="46.5" r="1.5" fill="#fff"/>`;
  const smile = h % 3 === 0 ? `<path d="M42 60 Q50 67 58 60" fill="none" stroke="${ink}" stroke-width="${sw * .8}" stroke-linecap="round"/>`
    : h % 3 === 1 ? `<path d="M44 61 Q50 64 56 61" fill="none" stroke="${ink}" stroke-width="${sw * .8}" stroke-linecap="round"/>`
      : `<ellipse cx="50" cy="62" rx="5" ry="4" fill="${ink}"/>`;
  const st = `stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"`;
  const blush = style.flat ? '' : `<circle cx="34" cy="57" r="4" fill="#ff7b9c" opacity=".45"/><circle cx="66" cy="57" r="4" fill="#ff7b9c" opacity=".45"/>`;
  let body = '';
  switch (card.species) {
    case 'crab': body = `<path d="M18 52 l-8 -14 l10 4 M82 52 l8 -14 l-10 4" fill="none" ${st}/><circle cx="14" cy="34" r="7" fill="${fur}" ${st}/><circle cx="86" cy="34" r="7" fill="${fur}" ${st}/><ellipse cx="50" cy="60" rx="32" ry="22" fill="${fur}" ${st}/><path d="M28 78 l-6 8 M38 81 l-3 9 M62 81 l3 9 M72 78 l6 8" ${st}/>`; break;
    case 'clam': body = `<path d="M16 62 Q50 10 84 62 Z" fill="${fur}" ${st}/><path d="M16 62 Q50 92 84 62 Z" fill="${shade(fur, -12)}" ${st}/><path d="M50 22 V62 M34 30 L42 62 M66 30 L58 62" stroke="${ink}" stroke-width="${sw * .5}" opacity=".5"/>`; break;
    case 'gull': case 'bird': case 'owl': {
      const belly = card.species === 'owl' ? shade(fur, 25) : '#fff';
      body = `<ellipse cx="50" cy="58" rx="28" ry="30" fill="${fur}" ${st}/><ellipse cx="50" cy="66" rx="17" ry="18" fill="${belly}" ${st}/>` +
        (card.species === 'owl' ? `<path d="M26 36 l-4 -12 l12 8 M74 36 l4 -12 l-12 8" fill="${fur}" ${st}/><circle cx="40" cy="48" r="9" fill="#fff" ${st}/><circle cx="60" cy="48" r="9" fill="#fff" ${st}/>` : '') +
        `<path d="M44 56 L50 64 L56 56 Z" fill="#f6a623" ${st}/><path d="M22 60 q-10 6 -6 18 M78 60 q10 6 6 18" fill="none" ${st}/>`; break;
    }
    case 'moth': body = `<path d="M50 50 Q14 18 12 52 Q16 74 50 58 Q84 74 88 52 Q86 18 50 50Z" fill="${fur}" ${st}/><ellipse cx="50" cy="60" rx="10" ry="22" fill="${shade(fur, -20)}" ${st}/><path d="M46 38 q-6 -14 -14 -16 M54 38 q6 -14 14 -16" fill="none" ${st}/>`; break;
    case 'star': body = `<path d="M50 10 L61 38 L91 40 L67 59 L75 89 L50 72 L25 89 L33 59 L9 40 L39 38 Z" fill="${fur}" ${st}/>`; break;
    case 'turtle': body = `<ellipse cx="50" cy="70" rx="34" ry="16" fill="${shade(fur, -15)}" ${st}/><path d="M18 70 Q50 18 82 70 Z" fill="${fur}" ${st}/><path d="M34 54 l16 -10 l16 10 l-6 14 h-20 z" fill="none" stroke="${ink}" stroke-width="${sw * .6}" opacity=".6"/><circle cx="50" cy="34" r="14" fill="${skin}" ${st}/>`; break;
    case 'ray': body = `<path d="M50 24 Q90 44 92 60 Q70 58 50 76 Q30 58 8 60 Q10 44 50 24Z" fill="${fur}" ${st}/><path d="M50 76 q4 12 14 16" fill="none" ${st}/>`; break;
    case 'robot': body = `<rect x="22" y="30" width="56" height="50" rx="8" fill="${fur}" ${st}/><rect x="30" y="38" width="40" height="26" rx="5" fill="${shade(fur, 35)}" ${st}/><circle cx="34" cy="74" r="3" fill="${ink}"/><circle cx="66" cy="74" r="3" fill="${ink}"/>`; break;
    case 'squid': body = `<path d="M24 54 Q24 14 50 14 Q76 14 76 54 Z" fill="${fur}" ${st}/>` + [28, 38, 50, 62, 72].map(x => `<path d="M${x} 54 q${(x - 50) / 6} 18 ${(x - 50) / 3} 34" fill="none" ${st} stroke-linecap="round"/>`).join(''); break;
    case 'whale': body = `<path d="M10 60 Q12 26 52 26 Q90 26 88 60 Q84 82 50 82 Q16 82 10 60Z" fill="${fur}" ${st}/><path d="M18 70 Q50 64 82 70" fill="none" stroke="#fff" stroke-width="${sw * 1.4}" opacity=".7"/><path d="M50 26 q-4 -10 -10 -12 M50 26 q4 -10 10 -12" fill="none" ${st}/>`; break;
    case 'fish': body = `<path d="M20 54 Q40 24 70 40 Q78 46 78 54 Q78 62 70 68 Q40 84 20 54Z" fill="${fur}" ${st}/><path d="M74 54 l16 -14 v28 z" fill="${shade(fur, -15)}" ${st}/>`; break;
    case 'camel': body = `<ellipse cx="50" cy="66" rx="30" ry="16" fill="${fur}" ${st}/><circle cx="40" cy="50" r="12" fill="${fur}" ${st}/><circle cx="60" cy="50" r="12" fill="${fur}" ${st}/><ellipse cx="50" cy="40" rx="15" ry="16" fill="${shade(fur, 10)}" ${st}/>`; break;
    case 'ghost': body = `<path d="M24 86 V44 Q24 16 50 16 Q76 16 76 44 V86 l-9 -8 l-9 8 l-8 -8 l-8 8 l-9 -8 z" fill="${style.mono ? fur : '#f7f4ff'}" ${st}/>`; break;
    case 'dragon': body = `<path d="M22 40 l-10 -16 l16 6 M78 40 l10 -16 l-16 6" fill="${shade(fur, -15)}" ${st}/><ellipse cx="50" cy="58" rx="30" ry="28" fill="${fur}" ${st}/><ellipse cx="50" cy="66" rx="14" ry="10" fill="${shade(fur, 25)}" ${st}/><path d="M40 22 l4 10 M60 22 l-4 10" ${st}/>`; break;
    case 'frog': body = `<ellipse cx="50" cy="62" rx="32" ry="24" fill="${fur}" ${st}/><circle cx="36" cy="40" r="11" fill="${fur}" ${st}/><circle cx="64" cy="40" r="11" fill="${fur}" ${st}/>`; break;
    case 'kid': body = `<path d="M26 92 Q26 70 50 70 Q74 70 74 92 Z" fill="${fur}" ${st}/><circle cx="50" cy="48" r="24" fill="${skin}" ${st}/><path d="M27 42 Q30 20 50 22 Q70 20 73 42 Q62 32 50 34 Q38 32 27 42Z" fill="${pick(['#2b1d12', '#6b3e1f', '#e0b04a', '#a33b20', '#1d1b26'], h >> 3)}" ${st}/>`; break;
    case 'pony': body = `<ellipse cx="50" cy="56" rx="26" ry="28" fill="#fff" ${st}/><path d="M28 40 Q20 60 30 76 M72 40 Q80 60 70 76" fill="none" stroke="${fur}" stroke-width="${sw * 3}" stroke-linecap="round"/>`; break;
    case 'yeti': body = `<path d="M18 64 Q14 22 50 18 Q86 22 82 64 Q78 88 50 88 Q22 88 18 64Z" fill="#eef3ff" ${st}/><ellipse cx="50" cy="52" rx="20" ry="16" fill="${fur}" ${st}/>`; break;
    default: { // blob, pup, otter, bear, walrus, mole, moose, goblin, raccoon, lemur, fox, sloth
      const ears = { pup: `<ellipse cx="24" cy="40" rx="9" ry="16" fill="${shade(fur, -18)}" ${st}/><ellipse cx="76" cy="40" rx="9" ry="16" fill="${shade(fur, -18)}" ${st}/>`,
        bear: `<circle cx="28" cy="28" r="10" fill="${fur}" ${st}/><circle cx="72" cy="28" r="10" fill="${fur}" ${st}/>`,
        otter: `<circle cx="30" cy="30" r="7" fill="${fur}" ${st}/><circle cx="70" cy="30" r="7" fill="${fur}" ${st}/>`,
        fox: `<path d="M24 36 L26 10 L44 28 Z M76 36 L74 10 L56 28 Z" fill="${fur}" ${st}/>`,
        goblin: `<path d="M24 48 L4 36 L26 40 Z M76 48 L96 36 L74 40 Z" fill="${fur}" ${st}/>`,
        moose: `<path d="M30 28 Q10 22 14 8 Q22 18 28 12 Q30 22 36 20 M70 28 Q90 22 86 8 Q78 18 72 12 Q70 22 64 20" fill="${shade(fur, -25)}" ${st}/>`,
        raccoon: `<path d="M26 34 L24 14 L40 26 Z M74 34 L76 14 L60 26 Z" fill="${fur}" ${st}/>`,
        lemur: `<circle cx="24" cy="36" r="10" fill="${fur}" ${st}/><circle cx="76" cy="36" r="10" fill="${fur}" ${st}/>`,
        mole: '', sloth: '', walrus: '', blob: '' }[card.species] || '';
      body = ears + `<path d="M18 62 Q16 24 50 22 Q84 24 82 62 Q80 88 50 88 Q20 88 18 62Z" fill="${fur}" ${st}/>`;
      if (card.species === 'raccoon') body += `<path d="M28 48 Q40 40 50 48 Q60 40 72 48 Q60 56 50 52 Q40 56 28 48Z" fill="${ink}" opacity=".8"/>`;
      if (card.species === 'walrus') body += `<path d="M42 64 v16 M58 64 v16" stroke="#fff" stroke-width="${sw * 1.8}" stroke-linecap="round"/><ellipse cx="50" cy="62" rx="14" ry="7" fill="${shade(fur, 15)}" ${st}/>`;
      if (card.species === 'sloth') body += `<ellipse cx="40" cy="49" rx="9" ry="6" fill="${shade(fur, -30)}"/><ellipse cx="60" cy="49" rx="9" ry="6" fill="${shade(fur, -30)}"/>`;
      if (card.species === 'pup' || card.species === 'otter' || card.species === 'bear') body += `<ellipse cx="50" cy="62" rx="12" ry="9" fill="${shade(fur, 30)}" ${st}/>`;
    }
  }
  const faceless = ['clam', 'ray'].includes(card.species) ? false : false;
  const face = (card.species === 'clam' ? `<g transform="translate(0,8)">${eye}${smile}</g>` : card.species === 'star' ? `<g transform="translate(0,6)">${eye}${smile}</g>` : card.species === 'turtle' ? `<g transform="translate(0,-14) scale(1)">${eye.replace(/cy="48"/g, 'cy="48"')}</g>` : eye + smile) + (faceless ? '' : blush);
  const hat = hatSvg(card.hat, ink, sw, col, card.species);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${body}${card.species === 'turtle' ? `<g transform="translate(0,-14)">${eye}</g>` : face}${hat}</svg>`;
}

function hatSvg(kind, ink, sw, col, sp) {
  const st = `stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"`;
  const y = sp === 'turtle' ? -6 : 0;
  const g = s => `<g transform="translate(0,${y})">${s}</g>`;
  switch (kind) {
    case 'cap': return g(`<path d="M28 30 Q30 12 50 12 Q70 12 72 30 Z" fill="${shade(col, -10)}" ${st}/><path d="M60 28 Q80 26 86 32 Q72 34 58 32Z" fill="${shade(col, -25)}" ${st}/>`);
    case 'bucket': return g(`<path d="M30 30 L34 12 H66 L70 30 Z" fill="#f4e2b8" ${st}/><path d="M22 30 H78" ${st} stroke-linecap="round"/>`);
    case 'visor': return g(`<path d="M26 28 Q50 20 74 28" fill="none" stroke="${col}" stroke-width="${sw * 2.4}" stroke-linecap="round"/><path d="M50 26 Q72 26 84 32 Q70 36 50 32Z" fill="${shade(col, -20)}" ${st}/>`);
    case 'crown': return g(`<path d="M30 26 L30 8 L40 18 L50 4 L60 18 L70 8 L70 26 Z" fill="#ffd23f" ${st}/>`);
    case 'beanie': return g(`<path d="M26 32 Q26 8 50 8 Q74 8 74 32 Z" fill="${shade(col, -15)}" ${st}/><circle cx="50" cy="6" r="5" fill="#fff" ${st}/>`);
    case 'sunhat': return g(`<path d="M10 32 Q50 42 90 32 Q80 26 70 26 Q50 22 30 26 Q20 26 10 32Z" fill="#f2d48a" ${st}/><path d="M30 27 Q30 6 50 6 Q70 6 70 27 Q50 32 30 27Z" fill="#f2d48a" ${st}/><path d="M30 24 Q50 30 70 24" fill="none" stroke="#ff7b6b" stroke-width="${sw * 1.8}"/><circle cx="64" cy="22" r="4" fill="#fff" ${st}/>`);
    case 'chef': return g(`<path d="M32 30 V20 Q22 18 26 8 Q34 0 42 6 Q50 -2 58 6 Q66 0 74 8 Q78 18 68 20 V30 Z" fill="#fff" ${st}/>`);
    case 'captain': return g(`<path d="M26 26 Q50 6 74 26 Z" fill="#fff" ${st}/><path d="M24 28 H76" stroke="${ink}" stroke-width="${sw * 1.6}"/><circle cx="50" cy="18" r="3" fill="#ffd23f"/>`);
    case 'helmet': return g(`<path d="M24 40 Q22 12 50 10 Q78 12 76 40 Z" fill="${shade(col, -10)}" ${st}/><path d="M50 10 V40" stroke="#fff" stroke-width="${sw * 1.4}"/>`);
    case 'headband': case 'bandana': return g(`<path d="M27 34 Q50 26 73 34" fill="none" stroke="${kind === 'bandana' ? '#e63946' : '#fff'}" stroke-width="${sw * 2.2}" stroke-linecap="round"/>`);
    case 'headset': return g(`<path d="M26 46 Q26 18 50 18 Q74 18 74 46" fill="none" ${st}/><rect x="20" y="40" width="9" height="14" rx="3" fill="${ink}"/><path d="M24 54 Q30 66 40 64" fill="none" ${st}/>`);
    case 'bow': return g(`<path d="M50 20 L36 12 V28 Z M50 20 L64 12 V28 Z" fill="#ff5fa2" ${st}/>`);
    case 'shell': return `<path d="M60 40 Q90 30 88 62 Q72 70 60 56 Z" fill="#f5c9a8" ${st}/>`;
    case 'lamp': return g(`<path d="M50 20 Q50 4 64 2" fill="none" ${st}/><circle cx="66" cy="4" r="5" fill="#fff6a5" ${st}/>`);
    case 'scarf': return `<path d="M30 76 Q50 84 70 76 L70 84 Q50 92 30 84 Z" fill="#e63946" ${st}/>`;
    case 'lei': return `<path d="M28 78 Q50 92 72 78" fill="none" stroke="#ff7eb6" stroke-width="${sw * 2.6}" stroke-dasharray="3 3" stroke-linecap="round"/>`;
    case 'turban': return g(`<path d="M32 30 Q30 12 50 14 Q70 12 68 30 Z" fill="#fff" ${st}/><circle cx="50" cy="20" r="3" fill="#e63946"/>`);
    case 'cherry': return g(`<circle cx="50" cy="8" r="6" fill="#e63946" ${st}/><path d="M50 2 Q54 -6 60 -6" fill="none" ${st}/>`);
    case 'bun': return `<path d="M14 66 Q14 50 30 54 L70 54 Q86 50 86 66 Q86 80 70 78 L30 78 Q14 80 14 66Z" fill="#e8a756" ${st} opacity=".95"/>`;
    case 'leaf': return g(`<path d="M50 22 Q46 8 54 2 Q66 8 56 20 Z" fill="#43a047" ${st}/>`);
    case 'antenna': return g(`<path d="M50 30 V12" ${st}/><circle cx="50" cy="10" r="5" fill="#ff5252" ${st}/>`);
    case 'horn': return g(`<path d="M44 26 L50 0 L56 26 Z" fill="#ffd23f" ${st}/>`);
    case 'whistle': return `<path d="M42 70 Q50 82 58 70" fill="none" stroke="#e63946" stroke-width="${sw}"/><rect x="46" y="78" width="10" height="6" rx="2" fill="#c0c0c0" ${st}/>`;
    case 'ranger': return g(`<path d="M18 30 H82 L68 24 Q50 2 32 24 Z" fill="#a0784a" ${st}/>`);
    case 'hood': return g(`<path d="M22 56 Q18 14 50 14 Q82 14 78 56 Q70 30 50 30 Q30 30 22 56Z" fill="#f6c90e" ${st}/>`);
    case 'tophat': return g(`<rect x="34" y="2" width="32" height="24" rx="2" fill="${ink}"/><path d="M24 28 H76" stroke="${ink}" stroke-width="${sw * 1.8}" stroke-linecap="round"/>`);
    default: return '';
  }
}

// Draws a card face to a canvas (used for 3D textures). Resolves once the art has loaded.
export function cardCanvas(card, o = {}) {
  const W = o.w || 360, H = Math.round(W * 1.4), c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const ink = o.ink || '#1d1b26', paper = o.paper || '#fffaf0', font = o.font || 'system-ui, sans-serif';
  const R = W * 0.07;
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  x.fillStyle = card.set === 0 ? 'transparent' : card.color; rr(0, 0, W, H, R); x.fill();
  if (card.set === 0) { const g = x.createLinearGradient(0, 0, W, H); ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#b983ff'].forEach((col, i) => g.addColorStop(i / 4, col)); x.fillStyle = g; rr(0, 0, W, H, R); x.fill(); }
  x.fillStyle = paper; rr(W * .05, W * .05, W * .9, H - W * .1, R * .7); x.fill();
  // art window
  x.fillStyle = o.artBg || shade(card.color, 38); rr(W * .1, W * .2, W * .8, W * .56, R * .5); x.fill();
  const badge = (X) => { x.fillStyle = card.color; x.beginPath(); x.arc(X, W * .14, W * .1, 0, 7); x.fill(); x.lineWidth = W * .012; x.strokeStyle = ink; x.stroke(); x.fillStyle = '#fff'; x.font = `700 ${W * .12}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = ink; x.lineWidth = W * .02; x.strokeText(card.pow, X, W * .147); x.fillText(card.pow, X, W * .147); };
  badge(W * .16); badge(W * .84);
  x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `700 ${W * .075}px ${font}`; x.fillText(card.lvl === 'S' || card.lvl === 'X' ? '' : card.lvl, W / 2, W * .13);
  let fs = W * .085; x.font = `700 ${fs}px ${font}`;
  while (x.measureText(card.name).width > W * .82 && fs > 10) { fs -= 1; x.font = `700 ${fs}px ${font}`; }
  x.fillText(card.name, W / 2, W * .84);
  x.font = `600 ${W * .045}px ${font}`; x.fillStyle = shade(card.color, -30); x.fillText(card.setName.toUpperCase(), W / 2, W * .91);
  if (card.text) {
    let y = W * .99;
    if (card.text.when) { x.fillStyle = ink; x.font = `700 ${W * .048}px ${font}`; x.fillText(card.text.when, W / 2, y); y += W * .065; }
    x.fillStyle = ink; x.font = `500 ${W * .047}px ${font}`;
    const words = card.text.text.split(' '); let line = ''; const lines = [];
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > W * .8) { lines.push(line); line = w; } else line = t; }
    lines.push(line); lines.forEach((l, i) => x.fillText(l, W / 2, y + i * W * .056));
  }
  return new Promise(res => {
    const img = new Image();
    img.onload = () => { x.drawImage(img, W * .27, W * .21, W * .46, W * .54); res(c); };
    img.onerror = () => res(c);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(critter(card, o.art || {}));
  });
}

function pick(arr, h) { return arr[h % arr.length]; }
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, v + amt * 2.55)) | 0;
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
}

