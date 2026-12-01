/** mulberry32 over a state word that lives in GameState.rng. Every draw advances it. */
export function nextFloat(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  const a = holder.rng;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextInt(holder: { rng: number }, n: number): number {
  return Math.floor(nextFloat(holder) * n);
}

/** Fisher-Yates on a copy. */
export function shuffle<T>(holder: { rng: number }, items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = nextInt(holder, i + 1);
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}
