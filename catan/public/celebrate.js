// Congratulate confetti (confetti-celebrate skill, verbatim as in catan/prototypes/c.html).
/**
 * Full-screen confetti (48 leaf-swaying flakes) plus optional streamer ribbons.
 * seed: any integer; rotates colours and ribbon sides so repeat presses differ.
 * ribbons: draw the 14 canvas streamers (Wits shows them on every other press).
 * sound: optional URL of a pop clip, played at 0.2 volume.
 */
export function celebrate({ seed = 0, ribbons = true, sound, colors = ['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff'] } = {}) {
  if (sound) { const a = new Audio(sound); a.volume = .2; a.play().catch(() => {}); }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const width = innerWidth, height = innerHeight;
  const layer = document.createElement('div');
  layer.className = 'celebrate-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement('i');
    const leavesEarly = i % 4 === 0;
    const direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? .1 : .9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * .26 : (Math.random() - .5) * width * .14;
    const sway = 16 + Math.random() * 27;
    const phase = Math.random() * Math.PI * 2;
    const spin = (Math.random() - .5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20;
      const x = origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase);
      const y = height * (leavesEarly ? .77 : 1.07) * p;
      return { transform: `translate(${x}px,${y}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, {
      duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000,
      delay: i % 13 * 21, fill: 'both',
    }).finished.then(() => flake.remove(), () => flake.remove());
  }

  if (ribbons) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ink = canvas.getContext('2d');
    if (ink) {
      ink.scale(scale, scale);
      ink.lineCap = 'round';
      ink.lineJoin = 'round';
      layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => {
        const left = (i + seed) % 2 === 0;
        return {
          x: left ? -8 : width + 8, y: height * (.48 + Math.random() * .3),
          vx: (left ? 1 : -1) * Math.min(width, 950) * (.36 + Math.random() * .45),
          vy: -height * (.46 + Math.random() * .47), phase: Math.random() * Math.PI * 2,
          thickness: 2 + Math.random() * 3, points: [],
        };
      });
      const start = performance.now();
      let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000;
        if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, .05);
        previous = now;
        ink.clearRect(0, 0, width, height);
        ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * .026;
          if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * .7) * dt; // wave + air drag
          r.vy += (height * .64 - r.vy * .36) * dt;                       // gravity + drag
          r.x += r.vx * dt;
          r.y += r.vy * dt;
          r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - .36) r.points.pop();     // 0.36 s trail
          ink.strokeStyle = colors[i % colors.length];
          ink.lineWidth = r.thickness;
          ink.beginPath();
          r.points.forEach((pt, j) => {
            const curl = Math.sin(time * 9 - j * .5 + r.phase) * Math.min(j * 1.3, 13);
            if (j === 0) ink.moveTo(pt.x, pt.y);
            else ink.lineTo(pt.x + curl, pt.y + curl * .4);
          });
          ink.stroke();
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}
export const POP = '/confetti-pop.mp3', POP_STREAMERS = '/confetti-pop-sound-effect.mp3';
