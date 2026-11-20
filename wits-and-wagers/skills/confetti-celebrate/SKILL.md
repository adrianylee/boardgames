---
name: confetti-celebrate
description: "Use when a browser game needs a celebration or \"Congratulate\" button, confetti, streamers or a win-screen burst, or when the user asks for \"the Wits & Wagers / Machi Koro congratulate effect\". Provides the portable celebrate() function: 48 leaf-swaying confetti flakes, 14 canvas streamers, a pop sound and a shared xN press counter."
---

# Congratulate confetti

The celebration from the Wits & Wagers game-over screen (itself copied from Machi Koro). Each press plays a pop at 20% volume and drops 48 small 6x9px flakes in four colours that sway like falling leaves and spin. Every other press also fires 14 curling canvas streamers from the lower left and right edges. A red xN badge counts presses while they keep coming within 2 s. The layer is fixed, click-through, and removes itself after about 4.25 s.

## Steps

1. Add the CSS and the `celebrate()` function below to the game's client.
2. Wire the button with the usage snippet. In multiplayer, send a "congratulate" event to the server and call `celebrate()` on every client when it arrives. Keep the press count and which clip to play on the server, so every screen agrees. Rate-limit each player to one press per 150 ms, and never replay old celebrations when someone joins or reloads.
3. Copy the two pop clips (`confetti-pop.mp3`, `confetti-pop-sound-effect.mp3`) from `~/boardgames/board-games/wits-and-wagers/public/` into the game's public folder.
4. With `prefers-reduced-motion`, the visuals are skipped and the sound still plays. Keep it that way.

## CSS

```css
.celebrate-layer { position:fixed; inset:0; overflow:hidden; pointer-events:none; z-index:9999; }
.celebrate-layer i { position:absolute; top:-14px; left:0; width:6px; height:9px; }
.celebrate-layer canvas { position:absolute; inset:0; width:100%; height:100%; }
/* optional press counter badge: put it on a button with position:relative */
.celebrate-count { position:absolute; right:-8px; top:-9px; min-width:23px; height:23px; display:grid; place-items:center;
  padding:0 3px; border-radius:999px; background:#d84130; color:#fff; font-size:.75rem; pointer-events:none; animation:celebrate-fade 2s both; }
@keyframes celebrate-fade { 0%,75% { opacity:1; } 100% { opacity:0; visibility:hidden; } }
```

## celebrate()

```js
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
```

## Usage

```js
let presses = 0, lastPress = 0;
button.addEventListener('click', () => {
  const now = Date.now();
  presses = now - lastPress < 2000 ? presses + 1 : 1;
  lastPress = now;
  const streamerClip = presses % 2 === 0;
  celebrate({ seed: presses, ribbons: streamerClip, sound: streamerClip ? '/confetti-pop-sound-effect.mp3' : '/confetti-pop.mp3' });
  button.querySelector('.celebrate-count')?.remove();
  const badge = Object.assign(document.createElement('span'), { className: 'celebrate-count', textContent: '×' + presses });
  button.append(badge);
  setTimeout(() => badge.remove(), 2000);
});
```

This version plays sound with `new Audio()` instead of the game's shared pre-decoded Web Audio buffers, so it needs no audio-unlock step.

## Reference

`references/guide.md` has the original code verbatim with file and line numbers (`src/client/feedback.mjs`, `app.mjs`, `room.mjs`, `refinements.css`), the server-side streak logic, the commit history, and the original prompts.
