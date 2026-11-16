export const BASE_VALUE = 100;
export const AUTHOR_BONUS = 300;
export const DENOMINATIONS = [25000, 10000, 5000, 2500, 500, 100];
const SAFE = BigInt(Number.MAX_SAFE_INTEGER);

// Room JSON uses numbers for ordinary balances and decimal strings beyond the safe integer range.
export function moneyValue(value) {
  const amount = BigInt(value);
  return amount >= -SAFE && amount <= SAFE ? Number(amount) : amount.toString();
}

export function validCash(value) {
  return (Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === 'string' && /^(?:0|[1-9]\d{0,69})$/.test(value));
}

export function addCash(a, b) {
  return moneyValue(BigInt(a) + BigInt(b));
}

export function subCash(a, b) {
  return moneyValue(BigInt(a) - BigInt(b));
}

export function compareCash(a, b) {
  return BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;
}

export function chipCounts(amount) {
  let remaining = BigInt(amount);
  return DENOMINATIONS.map((value) => {
    const denomination = BigInt(value);
    const count = moneyValue(remaining / denomination);
    remaining %= denomination;
    return { value, count };
  });
}

// A stack is its cash total, so its chips are always the largest denominations that make it up.
export function chipLayers(amount, limit = 12) {
  const layers = [];
  for (const { value, count } of chipCounts(amount)) {
    const shown = Math.min(Number(count), limit - layers.length);
    for (let i = 0; i < shown; i += 1) layers.push(value);
  }
  return layers;
}

/** One chip drawn uniformly from the chips in the stack, or null when the stack is empty. */
export function randomChip(amount, random) {
  const counts = chipCounts(amount).map(({ value, count }) => ({ value, count: Number(count) }));
  let pick = random() * counts.reduce((sum, { count }) => sum + count, 0);
  for (const { value, count } of counts) {
    if (pick < count) return value;
    pick -= count;
  }
  return counts.findLast(({ count }) => count)?.value ?? null;
}

export function availableStake(bank, otherStake) {
  const amount = BigInt(bank) - BigInt(otherStake);
  return amount > 0n ? moneyValue(amount) : 0;
}
