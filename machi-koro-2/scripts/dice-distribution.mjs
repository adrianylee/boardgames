// Internal check: 5000 one-die rolls and 5000 two-dice rolls through the game's own rollDice.
import { rollDice } from '../src/game/turn.ts';

const N = 5000;
const one = {}, two = {}; let doubles = 0;
for (let i = 0; i < N; i++) { const r = rollDice(1, Math.random); one[r.total] = (one[r.total] ?? 0) + 1; }
for (let i = 0; i < N; i++) { const r = rollDice(2, Math.random); two[r.total] = (two[r.total] ?? 0) + 1; if (r.doubles) doubles++; }
const chi = (obs, exp) => Object.keys(exp).reduce((a, k) => a + ((obs[k] ?? 0) - exp[k]) ** 2 / exp[k], 0);
const e1 = Object.fromEntries([1, 2, 3, 4, 5, 6].map(k => [k, N / 6]));
const e2 = Object.fromEntries([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(k => [k, N * (6 - Math.abs(7 - k)) / 36]));
console.log('ONE DIE');
for (const k in e1) console.log(k, one[k] ?? 0, ((one[k] ?? 0) / N * 100).toFixed(2) + '%', 'expected', (e1[k] / N * 100).toFixed(2) + '%');
console.log('chi2', chi(one, e1).toFixed(2), '(5 df; 11.07 is the 5% cutoff)');
console.log('TWO DICE');
for (const k in e2) console.log(k, two[k] ?? 0, ((two[k] ?? 0) / N * 100).toFixed(2) + '%', 'expected', (e2[k] / N * 100).toFixed(2) + '%');
console.log('chi2', chi(two, e2).toFixed(2), '(10 df; 18.31 is the 5% cutoff)');
console.log('doubles', doubles, (doubles / N * 100).toFixed(2) + '%', 'expected 16.67%');
