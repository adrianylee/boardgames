// Game Calendar rules (Player Calendar.pdf, rulebook p3, p4, p14, p16). Pure.
import type { Campaign, Half, Month } from './types.ts';

export const FUNDING_MIN = 0;
export const FUNDING_MAX = 10;
export const STARTING_FUNDING = 4;
export const LAST_MONTH = 12;

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** Win -2, lose +2, clamped 0..10. Early or late makes no difference. */
export function nextFunding(funding: number, won: boolean): number {
  return Math.min(FUNDING_MAX, Math.max(FUNDING_MIN, funding + (won ? -2 : 2)));
}

/**
 * Win: next month, early half. Early lose: same month, late half. Late lose: next month, early half.
 * `month: 13` means the year is over.
 */
export function nextSlot(month: Month, half: Half, won: boolean): { month: Month | 13; half: Half } {
  if (!won && half === 'early') return { month, half: 'late' };
  return { month: (month + 1) as Month | 13, half: 'early' };
}

/**
 * Month 12 end state: the campaign stores no extra flag. After the last December game (a win, or a loss in the late half)
 * `month` stays 12 and the last calendar row is December that ended the year.
 */
export function isCampaignOver(c: Pick<Campaign, 'calendar'>): boolean {
  const last = c.calendar[c.calendar.length - 1];
  if (!last || last.month !== LAST_MONTH) return false;
  return nextSlot(last.month, last.half, last.result === 'win').month === 13;
}
