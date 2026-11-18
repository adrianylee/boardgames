// Confetti and streamers, copied verbatim from Wits and Wagers (src/client/feedback.mjs: reduced, partyColors, launchRibbons, confetti).
// Only the wrapper differs: a classic script exposing window.MAParty instead of ES module exports.
(function (root) {
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const partyColors = ['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff'];

function launchRibbons(layer, width, height, burst) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ink = canvas.getContext('2d');
  if (!ink) return;
  ink.scale(scale, scale);
  ink.lineCap = 'round';
  ink.lineJoin = 'round';
  layer.append(canvas);
  const ribbons = Array.from({ length: 14 }, (_, i) => {
    const left = (i + burst) % 2 === 0;
    const x = left ? -8 : width + 8;
    const y = height * (.48 + Math.random() * .3);
    return {
      x, y, vx: (left ? 1 : -1) * Math.min(width, 950) * (.36 + Math.random() * .45),
      vy: -height * (.46 + Math.random() * .47), phase: Math.random() * Math.PI * 2,
      thickness: 2 + Math.random() * 3, points: [],
    };
  });
  const start = performance.now();
  let previous = start;
  function frame(now) {
    const age = (now - start) / 1000;
    if (!layer.isConnected || age >= 4) return;
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    ink.clearRect(0, 0, width, height);
    ink.globalAlpha = Math.min(1, (4 - age) * 2);
    ribbons.forEach((ribbon, i) => {
      const time = age - i * .026;
      if (time < 0) return;
      ribbon.vx += (Math.sin(time * 7 + ribbon.phase) * 235 - ribbon.vx * .7) * dt;
      ribbon.vy += (height * .64 - ribbon.vy * .36) * dt;
      ribbon.x += ribbon.vx * dt;
      ribbon.y += ribbon.vy * dt;
      ribbon.points.unshift({ x: ribbon.x, y: ribbon.y, time: age });
      while (ribbon.points.at(-1)?.time < age - .36) ribbon.points.pop();
      ink.strokeStyle = partyColors[i % partyColors.length];
      ink.lineWidth = ribbon.thickness;
      ink.beginPath();
      ribbon.points.forEach((point, j) => {
        const curl = Math.sin(time * 9 - j * .5 + ribbon.phase) * Math.min(j * 1.3, 13);
        if (j === 0) ink.moveTo(point.x, point.y);
        else ink.lineTo(point.x + curl, point.y + curl * .4);
      });
      ink.stroke();
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function confetti(burst, withRibbons = false) {
  if (reduced()) return;
  const layer = document.createElement('div');
  layer.className = 'confetti-full';
  layer.setAttribute('aria-hidden', 'true');
  const width = innerWidth;
  const height = innerHeight;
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
    flake.style.background = partyColors[(i + burst) % partyColors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, frame) => {
      const progress = frame / 20;
      const x = origin + drift * progress + sway * Math.sin(progress * Math.PI * 7 + phase);
      const y = height * (leavesEarly ? .77 : 1.07) * progress;
      return { transform: `translate(${x}px,${y}px) rotate(${progress * spin}deg)`, opacity: progress === 1 ? 0 : 1 };
    });
    flake.animate(frames, {
      duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000,
      delay: i % 13 * 21,
      fill: 'both',
    }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (withRibbons) launchRibbons(layer, width, height, burst);
  setTimeout(() => layer.remove(), 4250);
}
root.MAParty = { confetti };
})(window);
