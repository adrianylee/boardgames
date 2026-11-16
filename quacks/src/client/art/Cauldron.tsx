import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { END_SPACE, TRACK, TUBES } from '../../game/data.ts';
import type { PublicPlayer } from '../../game/view.ts';
import { chipMarkup, sparkle } from './tokens.tsx';
import { ARTWORK } from './manifest.ts';
import { play, vibrate } from '../sound.ts';

// ---------- spiral layout (computed once) ----------
interface Spot { x: number; y: number; R: number }
export const SPOTS: Spot[] = (() => {
  const pts: Spot[] = [{ x: 0, y: 0, R: 40 }];
  const Rof = (r: number) => 14 + r * 0.05;
  let th = -Math.PI / 2, r = 64;
  let px = r * Math.cos(th), py = r * Math.sin(th), acc = 0;
  pts.push({ x: px, y: py, R: Rof(r) });
  while (pts.length < TRACK.length) {
    const R = Rof(r), dth = .0015;
    th += dth;
    r += (2.4 * R / (2 * Math.PI)) * dth;
    const x = r * Math.cos(th), y = r * Math.sin(th);
    acc += Math.hypot(x - px, y - py);
    px = x; py = y;
    const last = pts[pts.length - 1];
    if (acc >= last.R + Rof(r) + 9) { pts.push({ x, y, R: Rof(r) }); acc = 0; }
  }
  const max = Math.max(...pts.slice(1).map(p => Math.hypot(p.x, p.y) + p.R));
  const k = 282 / max;
  pts.forEach((p, i) => { p.x *= k; p.y *= k; if (i) p.R *= k; });
  return pts;
})();

const fmt = (n: number) => n.toFixed(1);

function backMarkup(compact: boolean) {
  const swirl = (() => {
    let s = '';
    for (let arm = 0; arm < 6; arm++) {
      let d = '';
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, a = arm / 6 * Math.PI * 2 + t * 4, r = 16 + t * 300;
        d += `${i ? 'L' : 'M'}${fmt(r * Math.cos(a))} ${fmt(r * Math.sin(a))}`;
      }
      s += `<path d="${d}" stroke="${arm % 2 ? '#E6FFF2' : '#0F9A64'}" stroke-opacity="${arm % 2 ? .28 : .3}" stroke-width="38" fill="none" stroke-linecap="round"/>`;
    }
    return s;
  })();
  const swirl2 = (() => {
    let s = '';
    for (let arm = 0; arm < 3; arm++) {
      let d = '';
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = arm / 3 * Math.PI * 2 - t * 3.2, r = 40 + t * 250;
        d += `${i ? 'L' : 'M'}${fmt(r * Math.cos(a))} ${fmt(r * Math.sin(a))}`;
      }
      s += `<path d="${d}" stroke="#fff" stroke-opacity=".14" stroke-width="9" fill="none" stroke-linecap="round"/>`;
    }
    return s;
  })();
  let sparks = '', risers = '';
  if (!compact) {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 60 + (i * 97) % 230;
      sparks += sparkle(r * Math.cos(a), r * Math.sin(a), 4 + (i % 3) * 2, '#FFFBE0').replace('class="twinkle"', `class="twinkle" style="animation-delay:${-i * .37}s"`);
    }
    for (let i = 0; i < 22; i++) {
      const a = i * 2.399, r = 40 + ((i * 73) % 250);
      risers += `<circle cx="${fmt(r * Math.cos(a))}" cy="${fmt(r * Math.sin(a))}" r="${2.5 + (i % 4)}" fill="#F0FFF7" fill-opacity=".7" class="rise" style="animation-delay:${-((i * .53) % 6)}s;animation-duration:${4.5 + (i % 5)}s"/>`;
    }
  }
  const drips = [[-150, 1.1], [-120, .8], [-60, 1], [-30, .7], [20, .9], [200, .8], [235, 1.2]].map(([deg, s], i) =>
    `<g transform="rotate(${deg}) translate(0 -322)"><path class="drip" style="animation-delay:${-i * .6}s" d="M-${34 * s} 0q${34 * s}-${20 * s} ${68 * s} 0q-${6 * s} ${8 * s}-${12 * s} ${6 * s}q-${4 * s} ${24 * s}-${10 * s} ${24 * s}t-${10 * s}-${22 * s}q-${10 * s} ${4 * s}-${16 * s}-${2 * s}q-${8 * s} ${14 * s}-${14 * s} ${8 * s}z" fill="url(#slime)" stroke="#2F9A3A" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="${-12 * s}" cy="${-4 * s}" rx="${6 * s}" ry="${2.5 * s}" fill="#fff" opacity=".6"/></g>`).join('');
  return `<defs>
    <radialGradient id="brew" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#B8FFD8"/><stop offset=".45" stop-color="#5FE39A"/><stop offset=".85" stop-color="#22B573"/><stop offset="1" stop-color="#0E7A55"/></radialGradient>
    <radialGradient id="rim" cx=".5" cy=".5" r=".5"><stop offset=".84" stop-color="#4A3470"/><stop offset=".92" stop-color="#2B1C45"/><stop offset="1" stop-color="#140C24"/></radialGradient>
    <radialGradient id="slime" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#D8FFB0"/><stop offset=".6" stop-color="#8EF06A"/><stop offset="1" stop-color="#47C24A"/></radialGradient>
    <filter id="swirlF" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="44"/></filter>
    <filter id="blur6"><feGaussianBlur stdDeviation="6"/></filter><filter id="blur14"><feGaussianBlur stdDeviation="14"/></filter>
    <clipPath id="liq"><circle r="304"/></clipPath>
  </defs>
  ${compact ? '' : '<circle r="352" fill="#C77DFF" opacity=".45" filter="url(#blur14)"/>'}
  <circle r="344" fill="url(#rim)"/>
  <circle r="330" fill="none" stroke="url(#gold)" stroke-width="7"/>
  <g clip-path="url(#liq)">
    <circle r="304" fill="url(#brew)"/>
    ${compact ? `<g>${swirl}</g>` : `<g filter="url(#swirlF)"><g class="stir">${swirl}</g></g><g class="stir2">${swirl2}</g><g>${sparks}</g><g>${risers}</g>`}
    <circle r="304" fill="none" stroke="#06402C" stroke-width="26" opacity=".35" ${compact ? '' : 'filter="url(#blur6)"'}/>
  </g>
  ${compact ? '' : drips}
  <g transform="translate(0 340)"><path d="M0-28l8 17 19 2-14 13 4 19-17-10-17 10 4-19-14-13 19-2z" fill="url(#gold)" stroke="#A86F00" stroke-width="2.6" stroke-linejoin="round"/></g>`;
}

function cloudMarkup(compact: boolean) {
  let cd = `<defs><linearGradient id="cloudG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#EFFFF6"/><stop offset="1" stop-color="#BFF0D8"/></linearGradient>
  <filter id="cloudF" x="-30%" y="-30%" width="160%" height="160%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="d"/><feFlood flood-color="#3DAE80"/><feComposite in2="d" operator="in" result="o"/><feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/><feOffset in="b" dy="5" result="bo"/><feFlood flood-color="#05452E" flood-opacity=".4"/><feComposite in2="bo" operator="in" result="sh"/><feMerge><feMergeNode in="sh"/><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <g ${compact ? 'stroke="#3DAE80" stroke-width="2"' : 'filter="url(#cloudF)"'}>`;
  SPOTS.forEach((p, i) => {
    if (!i) return;
    const R = p.R, a0 = Math.atan2(p.y, p.x) + i;
    if (compact) { cd += `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${fmt(R * .92)}" fill="#F2FFF8"/>`; return; }
    cd += `<g transform="translate(${fmt(p.x)} ${fmt(p.y)})"><circle r="${fmt(R * .8)}" fill="url(#cloudG)"/>`;
    for (let j = 0; j < 6; j++) {
      const a = a0 + j / 6 * Math.PI * 2, rr = R * (j % 2 ? .42 : .5);
      cd += `<circle cx="${fmt(Math.cos(a) * R * .56)}" cy="${fmt(Math.sin(a) * R * .56)}" r="${fmt(rr)}" fill="url(#cloudG)"/>`;
    }
    cd += '</g>';
  });
  cd += '</g>';
  if (!compact) SPOTS.forEach((p, i) => {
    if (i) cd += `<ellipse cx="${fmt(p.x - p.R * .3)}" cy="${fmt(p.y - p.R * .38)}" rx="${fmt(p.R * .32)}" ry="${fmt(p.R * .16)}" fill="#fff" opacity=".9"/>`;
  });
  return cd;
}

function starPath(cx: number, cy: number, outer: number, inner: number, points: number) {
  let d = '';
  for (let k = 0; k < points * 2; k++) {
    const a = k / (points * 2) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? inner : outer;
    d += `${k ? 'L' : 'M'}${fmt(cx + rr * Math.cos(a))} ${fmt(cy + rr * Math.sin(a))}`;
  }
  return `${d}z`;
}

function spaceMarkup(i: number) {
  const p = SPOTS[i];
  const R = p.R;
  const [money, vp, ruby] = TRACK[i];
  if (i === 0) return '';
  let g = '';
  if (i === END_SPACE) g += `<path d="${starPath(0, 0, R * 1.45, R * 1.05, 12)}" fill="#FFD34D" stroke="#FF8A3D" stroke-width="2.5" stroke-linejoin="round"/>`;
  g += `<text y="${fmt(R * .28)}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="${fmt(R * .82)}" fill="#1D6E57" stroke="#fff" stroke-width="${fmt(R * .1)}" paint-order="stroke">${money}</text>`;
  if (vp) {
    const s = R * .42, x = -R * .66, y = R * .55;
    g += `<path d="${starPath(x, y, s, s * .62, 5)}" fill="#FF7FB8" stroke="#fff" stroke-width="${fmt(R * .07)}" stroke-linejoin="round"/><text x="${fmt(x)}" y="${fmt(y + s * .32)}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="${fmt(s * .85)}" fill="#fff">${vp}</text>`;
  }
  if (ruby) {
    const s = R * .3, x = R * .66, y = -R * .62;
    g += `<g transform="translate(${fmt(x)} ${fmt(y)})"><path d="M${-s} ${-s * .3}l${s * .45} ${-s * .6}h${s * 1.1}l${s * .45} ${s * .6}l${-s} ${s * 1.25}z" fill="url(#gem)" stroke="#8A0A2E" stroke-width="${fmt(R * .05)}" stroke-linejoin="round"/></g>`;
  }
  return g;
}

const BOTTLE = `<circle r="52" fill="#FF8AD8" opacity=".35" class="glow"/><g><rect x="-9" y="-46" width="18" height="16" rx="4" fill="#C8925A" stroke="#7A4E22" stroke-width="2.4"/><path d="M-8-32h16v10c14 5 22 15 22 28 0 18-14 28-30 28s-30-10-30-28c0-13 8-23 22-28z" fill="url(#bottle)" stroke="#8A1460" stroke-width="3" stroke-linejoin="round"/><path d="M-24 6q24 10 48 0" stroke="#fff" stroke-opacity=".5" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse cx="-12" cy="0" rx="5" ry="10" fill="#fff" opacity=".7" transform="rotate(20 -12 0)"/></g>${sparkle(26, -30, 7, '#FFF3A8')}${sparkle(-28, 22, 5, '#fff')}`;

const DROPLET = '<path d="M0-13c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17z" fill="#7FD3FF" stroke="#1F5E9A" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="-3" cy="2" rx="2.4" ry="4" fill="#fff" opacity=".8"/>';
const RAT = '<g><ellipse cx="0" cy="3" rx="11" ry="8" fill="#B9A6E8" stroke="#4B3A7A" stroke-width="2"/><circle cx="-8" cy="-4" r="5" fill="#D6C8FA" stroke="#4B3A7A" stroke-width="2"/><circle cx="8" cy="-4" r="5" fill="#D6C8FA" stroke="#4B3A7A" stroke-width="2"/><circle cx="-3" cy="2" r="1.6" fill="#2B1840"/><circle cx="3" cy="2" r="1.6" fill="#2B1840"/><path d="M10 8q10 4 8 12" stroke="#E79AC0" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>';

interface Fx { id: number; kind: 'splash' | 'boom'; x: number; y: number; R: number }

export const Cauldron = memo(function Cauldron({ player, accent, compact = false, overflow = false, round = 1, halo, reduced = false, live = true }: {
  player: PublicPlayer; accent: string; compact?: boolean; overflow?: boolean; round?: number; halo?: number | null; reduced?: boolean; live?: boolean;
}) {
  const back = useMemo(() => backMarkup(compact), [compact]);
  const clouds = useMemo(() => cloudMarkup(compact), [compact]);
  const groups = useRef<(SVGGElement | null)[]>([]);
  const cloudLayer = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const phi = useRef(0);
  const [fx, setFx] = useState<Fx[]>([]);
  const seen = useRef<Set<number> | null>(null);
  const wasExploded = useRef(player.exploded);

  const position = (i: number) => {
    const r = phi.current * Math.PI / 180, p = SPOTS[i];
    return { x: p.x * Math.cos(r) - p.y * Math.sin(r), y: p.x * Math.sin(r) + p.y * Math.cos(r), R: p.R };
  };

  useLayoutEffect(() => {
    const base = round * 24;
    let frame = 0;
    const apply = () => {
      const t = reduced || compact ? 0 : (performance.now() / (6 * 60 * 1000)) * 360;
      phi.current = (base + t) % 360;
      if (cloudLayer.current) cloudLayer.current.style.transform = `rotate(${phi.current}deg)`;
      for (let i = 1; i < SPOTS.length; i++) {
        const g = groups.current[i];
        if (!g) continue;
        const { x, y } = position(i);
        g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      }
    };
    apply();
    if (reduced || compact) return;
    const loop = () => { apply(); frame = requestAnimationFrame(loop); };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [round, reduced, compact]);

  useEffect(() => {
    const ids = new Set(player.cauldron.map(entry => entry.token.id));
    const fresh = seen.current ? player.cauldron.filter(entry => !seen.current!.has(entry.token.id)) : [];
    seen.current = ids;
    if (!live || compact) return;
    if (fresh.length) {
      play('plop');
      setFx(list => [...list, ...fresh.map(entry => ({ id: entry.token.id, kind: 'splash' as const, ...position(entry.pos) }))]);
      if (fresh.some(entry => TRACK[entry.pos][2])) setTimeout(() => play('ruby'), 250);
    }
  }, [player.cauldron, live, compact]);

  useEffect(() => {
    if (player.exploded && !wasExploded.current && live && !compact) {
      const last = player.cauldron.at(-1);
      const at = last ? position(last.pos) : { x: 0, y: 0, R: 30 };
      setTimeout(() => {
        vibrate([80, 40, 160]);
        setFx(list => [...list, { id: Date.now(), kind: 'boom', ...at }]);
        if (!reduced) stage.current?.animate([
          { transform: 'translate(0,0)' }, { transform: 'translate(-10px,5px) rotate(-1deg)' }, { transform: 'translate(9px,-6px) rotate(1deg)' },
          { transform: 'translate(-6px,-3px)' }, { transform: 'translate(5px,3px)' }, { transform: 'translate(0,0)' },
        ], { duration: 550 });
      }, 450);
    }
    wasExploded.current = player.exploded;
  }, [player.exploded, live, compact, reduced]);

  useEffect(() => {
    if (!fx.length) return;
    const timer = setTimeout(() => setFx(list => list.slice(1)), 1700);
    return () => clearTimeout(timer);
  }, [fx]);

  const byPos = new Map<number, typeof player.cauldron[number]>();
  for (const entry of player.cauldron) byPos.set(entry.pos, entry);
  const showRat = player.ratBonus > 0 && player.status !== 'waiting' ? player.start : player.ratBonus > 0 ? player.droplet + player.ratBonus : -1;

  return <div className={`cauldron ${compact ? 'compact' : ''}`} ref={stage} style={{ ['--accent' as string]: accent }}>
    {ARTWORK.boardBackdrop && !compact && <img className="board-backdrop" src={ARTWORK.boardBackdrop} alt="" />}
    <svg className="layer" viewBox="-380 -380 760 760" dangerouslySetInnerHTML={{ __html: back }} aria-hidden="true" />
    <div className="layer cloud-layer" ref={cloudLayer}>
      <svg viewBox="-380 -380 760 760" dangerouslySetInnerHTML={{ __html: clouds }} aria-hidden="true" />
    </div>
    <svg className="layer labels" viewBox="-380 -380 760 760" role="img"
      aria-label={`Cauldron: ${player.cauldron.length} tokens placed, boomberries ${player.whiteTotal} of ${player.limit}`}>
      <defs>
        <radialGradient id="halo"><stop offset="0" stopColor="#FFF3A0" stopOpacity=".95" /><stop offset="1" stopColor="#FFD34D" stopOpacity="0" /></radialGradient>
        <filter id="ds" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#2A0F4A" floodOpacity=".4" /></filter>
      </defs>
      <g dangerouslySetInnerHTML={{ __html: BOTTLE }} />
      {SPOTS.map((spot, i) => {
        if (!i) return null;
        const entry = byPos.get(i);
        const R = spot.R;
        return <g key={i} ref={el => { groups.current[i] = el; }}>
          {halo === i && <circle r={R * 1.4} fill="url(#halo)" className="glow" />}
          <g dangerouslySetInnerHTML={{ __html: spaceMarkup(i) }} />
          {player.droplet === i && <g transform={`translate(${-R * .2} ${-R * .95}) scale(${R / 22})`} dangerouslySetInnerHTML={{ __html: DROPLET }} />}
          {showRat === i && <g transform={`translate(${R * .5} ${R * .85}) scale(${R / 24})`} dangerouslySetInnerHTML={{ __html: RAT }} />}
          {entry && <g className={live && !compact ? 'chip-drop' : undefined} key={entry.token.id} data-tip={`${entry.as?.color ?? entry.token.color}:${entry.as?.value ?? entry.token.value}`}>
            <svg x={-R * 1.3} y={-R * 1.3} width={R * 2.6} height={R * 2.6} viewBox="-50 -50 100 100" overflow="visible" filter="url(#ds)"
              dangerouslySetInnerHTML={{ __html: chipMarkup(entry.as?.color ?? entry.token.color, entry.as?.value ?? entry.token.value) }} />
          </g>}
        </g>;
      })}
    </svg>
    <svg className="layer fx" viewBox="-380 -380 760 760" aria-hidden="true">
      {fx.map(effect => effect.kind === 'splash'
        ? <g key={`s${effect.id}`}>
          <circle cx={effect.x} cy={effect.y} r={effect.R} fill="none" stroke="#FFF3A8" strokeWidth={5} className="splash" />
          {Array.from({ length: 8 }, (_, k) => <g key={k} className="burst" style={{ ['--dx' as string]: `${Math.cos(k / 8 * Math.PI * 2) * effect.R * 2}px`, ['--dy' as string]: `${Math.sin(k / 8 * Math.PI * 2) * effect.R * 2}px` }}
            dangerouslySetInnerHTML={{ __html: sparkle(effect.x, effect.y, 5, '#FFF3A8', '') }} />)}
        </g>
        : <g key={`b${effect.id}`}>
          {Array.from({ length: 16 }, (_, k) => <circle key={`c${k}`} cx={effect.x} cy={effect.y} r={16 + (k * 7) % 16} fill="#E9DDF7" opacity={.9} className="burst slow"
            style={{ ['--dx' as string]: `${Math.cos(k * 2.4) * (60 + (k * 37) % 120)}px`, ['--dy' as string]: `${Math.sin(k * 2.4) * (60 + (k * 37) % 120)}px` }} />)}
          {Array.from({ length: 36 }, (_, k) => <g key={`p${k}`} className="burst" style={{ ['--dx' as string]: `${Math.cos(k * 1.7) * (90 + (k * 53) % 240)}px`, ['--dy' as string]: `${Math.sin(k * 1.7) * (90 + (k * 53) % 240)}px` }}
            dangerouslySetInnerHTML={{ __html: sparkle(effect.x, effect.y, 5 + (k % 7), ['#FF6A8A', '#FFB347', '#FFE27A', '#B58CFF', '#8FE3FF', '#ffffff'][k % 6], '') }} />)}
          <g className="pop"><path d={starPath(effect.x, effect.y, 170, 108, 14)} fill="#FFE27A" stroke="#FF6A3D" strokeWidth={5} strokeLinejoin="round" />
            <text x={effect.x} y={effect.y + 24} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight={700} fontSize={72} fill="#fff" stroke="#E0302A" strokeWidth={11} paintOrder="stroke" strokeLinejoin="round">BOOM!</text></g>
        </g>)}
    </svg>
    {overflow && <div className="overflow-bowl" aria-label="Overflow bowl">
      <span>{player.overflow.length ? `${player.overflow.length} in bowl` : 'Bowl'}</span>
    </div>}
  </div>;
});

export function TubeRack({ position, compact = false }: { position: number; compact?: boolean }) {
  return <div className={`tube-rack ${compact ? 'compact' : ''}`} aria-label={`Test tube droplet on tube ${position}`}>
    {TUBES.map((bonus, i) => <div key={i} className={`tube ${i === position ? 'here' : ''} ${i < position ? 'passed' : ''}`}>
      <span className="tube-bonus">
        {bonus.kind === 'start' ? '◦' : bonus.kind === 'ruby' ? <span className="gem" /> : bonus.kind === 'vp' ? <b>{bonus.n}★</b>
          : <svg width="20" height="20" viewBox="-50 -50 100 100" dangerouslySetInnerHTML={{ __html: chipMarkup(bonus.color, bonus.value) }} />}
      </span>
      {i === position && <span className="tube-drop" />}
    </div>)}
  </div>;
}
