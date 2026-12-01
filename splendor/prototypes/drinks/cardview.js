import { createPresentation } from '../../src/presentation.js';

export const COLORS = ['black', 'white', 'red', 'blue', 'green'];
export const THEME = { spirits: null, patrons: null, cards: null, display: null };

export async function loadTheme() {
  const [th, cards, nobles] = await Promise.all([
    fetch('theme.json').then(r => r.json()),
    fetch('cards.theme.json').then(r => r.json()),
    fetch('../../data/nobles-full.json').then(r => r.json()),
  ]);
  const overlay = { labels: { resources: {}, cards: {}, nobles: {} }, assets: { resources: {}, cards: {}, nobles: {} } };
  for (const [k, s] of Object.entries(th.spirits)) { overlay.labels.resources[k] = s.name; overlay.assets.resources[k] = s.icon; }
  for (const [id, c] of Object.entries(cards)) { overlay.labels.cards[id] = c.name; overlay.assets.cards[id] = c.art; }
  for (const [id, p] of Object.entries(th.patrons)) { overlay.labels.nobles[id] = p.name; overlay.assets.nobles[id] = p.art; }
  THEME.spirits = th.spirits; THEME.patrons = th.patrons; THEME.cards = cards; THEME.nobles = nobles;
  THEME.display = createPresentation(overlay);
  const css = document.documentElement.style;
  for (const [k, s] of Object.entries(th.spirits)) { css.setProperty('--c-' + k, s.color); css.setProperty('--rim-' + k, s.rim); css.setProperty('--ink-' + k, s.ink); }
  return THEME;
}

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const icon = k => `<img class="si" src="${THEME.display.asset('resources', k)}" alt="${esc(THEME.display.label('resources', k))}" draggable="false">`;
const label = k => THEME.display.label('resources', k);

export const chip = (c, n, cls = '') => `<span class="chip ${cls}" data-c="${c}" data-n="${n}" style="--c:${THEME.spirits[c].color};--rim:${THEME.spirits[c].rim};--ink:${THEME.spirits[c].ink}" title="${esc(label(c))}">${icon(c)}<b>${n}</b></span>`;

export function costChips(cost, bonus = null) {
  return COLORS.filter(c => cost[c] > 0).map(c => chip(c, cost[c], bonus && bonus[c] >= cost[c] ? 'covered' : '')).join('');
}

export function cardHtml(def, opts = {}) {
  const t = THEME.cards[def.id], sp = THEME.spirits[def.bonus];
  const cls = ['card', 'tier' + def.tier, opts.cls ?? ''].join(' ');
  return `<div class="${cls}" data-id="${def.id}" data-key="card:${def.id}" data-tip="${def.id}" data-tier="${def.tier}" data-points="${def.points}" data-bonus="${def.bonus}" style="--acc:${sp.color};--rim:${sp.rim}">
<div class="art"><img src="${t.art}" alt="${esc(t.name)}" draggable="false"><span class="pts" data-v="${def.points}">${def.points || ''}</span><span class="bonus" data-c="${def.bonus}" title="${esc(label(def.bonus))}">${icon(def.bonus)}</span></div>
<div class="nm">${esc(t.name)}</div><div class="cost">${costChips(def.cost, opts.bonus)}</div></div>`;
}

export function nobleHtml(def, opts = {}) {
  const p = THEME.patrons[def.id];
  return `<div class="noble ${opts.cls ?? ''}" data-id="${def.id}" data-key="noble:${def.id}" data-points="${def.points}" data-tip="n:${def.id}">
<img class="portrait" src="${p.art}" alt="${esc(p.name)}" draggable="false"><div class="ninfo"><div class="nn">${esc(p.name)}</div><div class="nt">${esc(p.title)}</div><div class="req">${COLORS.filter(c => def.requirement[c] > 0).map(c => chip(c, def.requirement[c])).join('')}</div></div><span class="npts" data-v="${def.points}">${def.points}</span></div>`;
}

const FR = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
export function oz(ml) {
  const q = Math.round(ml / 29.57 * 4) / 4, w = Math.floor(q), f = q - w;
  return (w ? w : '') + (FR[f] ?? '') + ' oz';
}

export function tipHtml(id, def) {
  const t = THEME.cards[id], sp = THEME.spirits[def.bonus];
  const kind = t.kind === 'house' ? (t.basedOn ? `House variation of ${esc(t.basedOn)}` : 'House signature') : t.kind === 'variant' ? 'Modern variant' : 'Classic';
  const mix = Object.entries(t.shares).sort((a, b) => b[1] - a[1]);
  const bar = mix.map(([c, v]) => `<i style="flex:${v};background:${THEME.spirits[c].color}"></i>`).join('');
  const legend = mix.map(([c, v]) => `<span>${icon(c)}${v}%</span>`).join('');
  const rows = t.ingredients.map(i => `<li>${i.spirits.map(s => `<em style="background:${THEME.spirits[s].color}"></em>`).join('') || '<em class="none"></em>'}<span class="am">${esc(i.amount)}${i.ml ? ` <small>${oz(i.ml)}</small>` : ''}</span><span>${esc(i.name)}</span></li>`).join('');
  return `<h4>${esc(t.name)}</h4><div class="kind">${kind} · ${esc(t.glass)}</div><ul>${rows}</ul><div class="mixbar">${bar}</div><div class="legend">${legend}</div><p>${esc(t.method)}</p><div class="meta">${def.points} point${def.points === 1 ? '' : 's'} · adds one ${esc(sp.name)} bottle · costs ${COLORS.filter(c => def.cost[c] > 0).map(c => def.cost[c] + ' ' + esc(THEME.spirits[c].short)).join(', ') || 'nothing'}</div>`;
}

export function nobleTip(id, def) {
  const p = THEME.patrons[id];
  return `<h4>${esc(p.name)}</h4><div class="kind">${esc(p.title)}</div><div class="meta">Visits a bar with ${COLORS.filter(c => def.requirement[c] > 0).map(c => def.requirement[c] + ' ' + esc(THEME.spirits[c].short) + ' bottles').join(', ')}. Worth ${def.points} points.</div>`;
}
