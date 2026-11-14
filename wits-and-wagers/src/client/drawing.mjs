import { decodeDrawing, DRAWING_GRID, encodeDrawing, MAX_DRAWING_POINTS } from '../game/drawings.mjs';

const ns = 'http://www.w3.org/2000/svg';
export const drawingViewBox = '0 0 240 82';

function pathData(stroke) {
  const [first, ...rest] = stroke;
  if (!first) return '';
  const point = ([x, y]) => [x * 240 / DRAWING_GRID, y * 82 / DRAWING_GRID].join(' ');
  return 'M' + point(first) + ' ' + (rest.length ? rest.map((p) => 'L' + point(p)).join(' ') : 'l.08 .08');
}

export function drawingMarkup(encoded) {
  if (!encoded) return '';
  return '<svg class="plaque-drawing" viewBox="0 0 240 82" preserveAspectRatio="none" role="img" aria-label="Player doodle">' +
    decodeDrawing(encoded).map((stroke) => '<path d="' + pathData(stroke) + '"/>').join('') + '</svg>';
}

export function attachDrawing(pad, clear, initial, save) {
  let strokes = decodeDrawing(initial);
  let active = null;
  let path;
  let pending;
  const flush = () => {
    clearTimeout(pending);
    pending = undefined;
    save(encodeDrawing(strokes));
  };
  function schedule() {
    pending ??= setTimeout(flush, 140);
  }
  function draw(stroke) {
    const element = document.createElementNS(ns, 'path');
    element.setAttribute('d', pathData(stroke));
    pad.append(element);
    return element;
  }
  strokes.forEach(draw);
  function point(event) {
    const matrix = pad.getScreenCTM();
    if (!matrix) return null;
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    if (local.x < 0 || local.x > 240 || local.y < 0 || local.y > 82) return null;
    return [Math.round(local.x / 240 * DRAWING_GRID), Math.round(local.y / 82 * DRAWING_GRID)];
  }
  const count = () => strokes.reduce((total, stroke) => total + stroke.length, 0);
  pad.addEventListener('pointerdown', (event) => {
    if (active || event.button !== 0 || count() >= MAX_DRAWING_POINTS || strokes.length >= 80) return;
    const next = point(event);
    if (!next) return;
    event.preventDefault();
    pad.setPointerCapture(event.pointerId);
    active = [next];
    strokes.push(active);
    path = draw(active);
    schedule();
  });
  pad.addEventListener('pointermove', (event) => {
    if (!active || !pad.hasPointerCapture(event.pointerId) || count() >= MAX_DRAWING_POINTS) return;
    const next = point(event);
    if (!next) {
      active = [];
      path = null;
      return;
    }
    if (!path) {
      if (strokes.length >= 80) return;
      active = [next];
      strokes.push(active);
      path = draw(active);
      schedule();
      return;
    }
    if (active.at(-1).every((value, index) => value === next[index])) return;
    active.push(next);
    path.setAttribute('d', pathData(active));
    schedule();
  });
  const end = () => {
    if (!active) return;
    active = null;
    flush();
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  clear.addEventListener('click', () => {
    strokes = [];
    active = null;
    pad.replaceChildren();
    flush();
  });
}
