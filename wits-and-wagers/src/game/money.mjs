export const BASE_VALUE = 100;
export const AUTHOR_BONUS = 300;
export const DENOMINATIONS = [2500, 500, 100];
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

export function availableStake(bank, otherStake) {
  const amount = BigInt(bank) - BigInt(otherStake);
  return amount > 0n ? moneyValue(amount) : 0;
}
