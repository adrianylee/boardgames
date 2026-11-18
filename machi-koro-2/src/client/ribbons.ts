// Streamers copied from Wits and Wagers (wits-and-wagers/src/client/feedback.mjs, launchRibbons).

const partyColors = ['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff'];

interface Ribbon {
  x: number; y: number; vx: number; vy: number; phase: number; thickness: number;
  points: { x: number; y: number; time: number }[];
}

export function launchRibbons(layer: HTMLElement, width: number, height: number, burst: number) {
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
  const ribbons: Ribbon[] = Array.from({ length: 14 }, (_, i) => {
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
  const frame = (now: number) => {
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
      while ((ribbon.points.at(-1)?.time ?? age) < age - .36) ribbon.points.pop();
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
  };
  requestAnimationFrame(frame);
}
