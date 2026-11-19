import { answerValue, cash } from './views.mjs';
import { playClip, prepareFeedback } from './feedback.mjs';
import { addCash } from '../game/money.mjs';

let context;
export function unlockAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    context ??= new Audio();
    prepareFeedback(context);
    if (context.state === 'suspended') void context.resume().catch(() => {});
  } catch { /* Sound is optional. */ }
}

const tunes = {
  click: [[530, 0, .055]], submit: [[740, 0, .08], [988, .055, .12]],
  nudge: [[240, 0, .08], [320, .07, .08]], shuffle: [[330, 0, .06], [494, .075, .12]],
  chip: [[280, 0, .06]], pick: [[440, 0, .11], [587, .08, .13]],
  bet: [[330, 0, .08], [440, .08, .15]], reveal: [[294, 0, .18], [392, .15, .22], [494, .33, .35]],
  win: [[392, 0, .14], [494, .12, .16], [587, .25, .28]],
  punch: [[190, 0, .06]], hit: [[150, 0, .07], [96, .045, .11]], stun: [[620, 0, .08], [470, .07, .09], [330, .15, .2]],
  boost: [[523, 0, .07], [784, .06, .08], [1047, .12, .14]], pickup: [[880, 0, .05], [1175, .045, .1]],
  drop: [[330, 0, .07], [208, .06, .13]], count: [[440, 0, .14]], ping: [[1175, 0, .05], [1568, .06, .1]], go: [[587, 0, .1], [784, .09, .12], [1175, .19, .3]], whistle: [[1320, 0, .11], [1320, .15, .24]],
};
export function sound(name, muted) {
  if (muted || context?.state !== 'running') return;
  for (const [frequency, delay, length] of tunes[name] ?? []) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.frequency.value = frequency;
    oscillator.type = 'triangle';
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(.055, start + .013);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  }
}

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function fly(from, to, amount, delay) {
  const a = from?.getBoundingClientRect();
  const b = to?.getBoundingClientRect();
  if (!a?.width || !b?.width) return;
  const chip = document.createElement('span');
  chip.className = 'bank-flight';
  chip.setAttribute('aria-hidden', 'true');
  chip.textContent = cash(amount);
  chip.style.left = a.left + a.width / 2 + 'px';
  chip.style.top = a.top + a.height / 2 + 'px';
  document.body.append(chip);
  const dx = b.left + b.width / 2 - a.left - a.width / 2;
  const dy = b.top + b.height / 2 - a.top - a.height / 2;
  const animation = chip.animate([
    { transform: 'translate(-50%,-50%) scale(.72)', opacity: 0 },
    { transform: `translate(calc(-50% + ${dx * .45}px),calc(-50% + ${dy * .45 - 30}px)) scale(1)`, opacity: 1 },
    { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.8)`, opacity: 0 },
  ], { duration: 1750, delay, easing: 'ease-in-out' });
  animation.finished.then(() => chip.remove(), () => chip.remove());
}

function popWinningCard(winner) {
  const rect = winner.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const clone = winner.cloneNode(true);
  clone.classList.add('winner-spotlight');
  clone.setAttribute('aria-hidden', 'true');
  clone.inert = true;
  clone.querySelectorAll('.placed-stacks,.card-controls').forEach((node) => node.remove());
  const scale = Math.min(2.63, (innerWidth - 24) / rect.width, (innerHeight - 24) / rect.height);
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const halfW = rect.width * scale / 2 + 10;
  const halfH = rect.height * scale / 2 + 10;
  const dx = Math.max(halfW, Math.min(innerWidth - halfW, x)) - x;
  const dy = Math.max(halfH, Math.min(innerHeight - halfH, y)) - y;
  const plaqueHeight = getComputedStyle(winner).getPropertyValue('--plaque-height');
  clone.style.setProperty('--plaque-height', plaqueHeight);
  Object.assign(clone.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  document.body.append(clone);
  const plaques = clone.querySelector('.plaque-stack');
  if (plaques) plaques.scrollTop = winner.querySelector('.plaque-stack').scrollTop;
  clone.animate([
    { transform: 'translate(0,0) scale(1)', offset: 0 },
    { transform: `translate(${dx}px,${dy}px) scale(${scale})`, offset: .29 },
    { transform: `translate(${dx}px,${dy}px) scale(${scale})`, offset: .74 },
    { transform: 'translate(0,0) scale(1)', offset: 1 },
  ], { duration: 1500, easing: 'ease-in-out' }).finished.then(() => clone.remove(), () => clone.remove());
}

export function playReveal(state, isMuted, playOutcome = true) {
  const value = document.querySelector('#answer-count');
  const winner = document.querySelector('[data-slot="' + state.result.winningSlotId + '"]');
  const bank = document.querySelector('#bank');
  if (!value || !winner) return;
  const answer = state.result.answer;
  const results = state.result.results;
  const who = results.find((r) => r.id === state.me);
  const ready = document.querySelector('#ready');
  const announce = document.querySelector('#actual-answer');
  const format = (n) => answerValue(n, state.question.unit);
  const reveal = () => {
    if (playOutcome && who) playClip(who.change > 0 ? 'round-fanfare' : 'round-sad', .14, isMuted);
  };
  const completed = () => {
    value.textContent = format(answer);
    announce.textContent = 'Answer: ' + format(answer) + (state.question.unit === '%' ? '' : ' ' + state.question.unit);
    winner.classList.add('winner-visible');
    document.querySelector('.game')?.classList.add('awards-visible', 'reveal-complete');
    if (ready && !ready.dataset.waiting) ready.disabled = false;
    const replay = document.querySelector('#replay');
    if (replay && replay.textContent === 'Play again') replay.disabled = false;
  };
  if (reduce() || !playOutcome) {
    reveal();
    completed();
    return;
  }
  if (ready) ready.disabled = true;
  const started = performance.now();
  const frame = (now) => {
    if (!value.isConnected) return;
    const progress = Math.min(1, (now - started) / 2100);
    const current = answer * (1 - (1 - progress) ** 3);
    value.textContent = format(Number(current.toFixed(Number.isInteger(answer) ? 0 : 2)));
    if (progress < 1) requestAnimationFrame(frame);
    else {
      value.textContent = format(answer);
      announce.textContent = 'Answer: ' + format(answer) + (state.question.unit === '%' ? '' : ' ' + state.question.unit);
      winner.classList.add('winner-visible');
      winner.getAnimations().filter((animation) => animation.playState === 'paused').forEach((animation) => animation.play());
      popWinningCard(winner);
      document.querySelector('.game')?.classList.add('awards-visible');
      reveal();
      for (const [i, result] of results.entries()) {
        const seat = result.id === state.me ? document.querySelector('#my-cash') :
          document.querySelector('[data-player="' + result.id + '"]');
        if (result.lost) fly(seat, bank, result.lost, i * 24);
        if (addCash(result.profit, result.bonus)) fly(bank, seat, addCash(result.profit, result.bonus), 260 + i * 24);
      }
      setTimeout(completed, 2500);
    }
  };
  requestAnimationFrame(frame);
}
