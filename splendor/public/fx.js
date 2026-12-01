export const fx = { speed: 1, reduced: false };
try { fx.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* no matchMedia */ }

let stage = null, layer = null, canvas = null, ctx = null, particles = [], raf = 0;
export function init(stageEl, layerEl, canvasEl) { stage = stageEl; layer = layerEl; canvas = canvasEl; ctx = canvas.getContext('2d'); }
export const dur = ms => (fx.reduced ? 0 : ms / fx.speed);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function rectOf(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = s.width / 1280;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
}

export function fly(html, from, to, o = {}) {
  if (!from || !to || fx.reduced) return Promise.resolve();
  const el = document.createElement('div');
  el.className = 'flier';
  el.innerHTML = html;
  Object.assign(el.style, { left: from.x + 'px', top: from.y + 'px', width: from.w + 'px', height: from.h + 'px' });
  layer.appendChild(el);
  const dx = to.x - from.x, dy = to.y - from.y, s = to.w / from.w, arc = o.arc ?? 40;
  const frames = [
    { transform: 'translate(0,0) scale(1) rotate(0deg)', offset: 0 },
    { transform: `translate(${dx * .5}px,${dy * .5 - arc}px) scale(${((1 + s) / 2 * 1.12).toFixed(3)}) rotate(${o.rot ?? 0}deg)`, offset: .5 },
    { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(0deg)`, offset: 1 },
  ];
  const a = el.animate(frames, { duration: dur(o.dur ?? 620), delay: dur(o.delay ?? 0), easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'both' });
  // A hidden or throttled tab may never finish the animation; the timer keeps the frame queue moving.
  const total = dur(o.dur ?? 620) + dur(o.delay ?? 0);
  return Promise.race([a.finished.catch(() => {}), sleep(total + 400)]).then(() => el.remove());
}

export function pop(text, at, cls = '') {
  if (!at) return;
  const el = document.createElement('div');
  el.className = 'popfx ' + cls;
  el.textContent = text;
  el.style.left = at.x + at.w / 2 + 'px'; el.style.top = at.y + 'px';
  layer.appendChild(el);
  if (fx.reduced) { setTimeout(() => el.remove(), 900); return; }
  el.animate([{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-18px) scale(1.25)', opacity: 1, offset: .3 }, { transform: 'translate(-50%,-52px) scale(1)', opacity: 0 }], { duration: dur(1100), easing: 'ease-out' }).finished.then(() => el.remove());
}

export function bump(el) {
  if (!el || fx.reduced) return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: dur(420), easing: 'cubic-bezier(.3,1.6,.5,1)' });
}

export function banner(text, sub = '', cls = '') {
  const el = document.createElement('div');
  el.className = 'banner ' + cls;
  el.innerHTML = `<b>${text}</b>${sub ? `<span>${sub}</span>` : ''}`;
  layer.appendChild(el);
  if (fx.reduced) return sleep(700).then(() => el.remove());
  return el.animate([{ transform: 'translateX(-60%)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1, offset: .2 }, { transform: 'translateX(0)', opacity: 1, offset: .75 }, { transform: 'translateX(60%)', opacity: 0 }], { duration: dur(1300), easing: 'ease-in-out' }).finished.then(() => el.remove());
}

const COLS = ['#e3a91f', '#2a9b4f', '#1f78d1', '#c8381a', '#dfeaf3', '#ff8fb0'];
export function confetti(x, y, n = 70, spread = 1) {
  if (fx.reduced || !ctx) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (2 + Math.random() * 7) * spread;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, r: 3 + Math.random() * 4, c: COLS[i % COLS.length], life: 70 + Math.random() * 50, kind: i % 3, rot: Math.random() * 6 });
  }
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) {
    p.life--; p.vy += 0.28; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += 0.1;
    ctx.globalAlpha = Math.min(1, p.life / 25); ctx.fillStyle = p.c; ctx.strokeStyle = '#2b1c15'; ctx.lineWidth = 1;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    if (p.kind === 0) { ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 7); ctx.fill(); ctx.stroke(); }
    else if (p.kind === 1) { ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); }
    else { ctx.globalAlpha *= .7; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 7); ctx.strokeStyle = '#fff'; ctx.stroke(); }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  raf = particles.length ? requestAnimationFrame(tick) : 0;
  if (!particles.length) ctx.clearRect(0, 0, canvas.width, canvas.height);
}
