import type { Color } from '../../game/data.ts';

/**
 * Swappable artwork. Every entry is optional: leave it null to use the built-in vector art,
 * or point it at a file in /public (for example '/art/tokens/orange.webp').
 * Token images should be square with a transparent background; the value numeral is drawn on top.
 */
export const ARTWORK: {
  tokens: Record<Color, string | null>;
  boardBackdrop: string | null;
  homeHero: string | null;
} = {
  tokens: { orange: null, white: null, green: null, blue: null, red: null, yellow: null, purple: null, black: null, loco: null },
  boardBackdrop: null,
  homeHero: null,
};
