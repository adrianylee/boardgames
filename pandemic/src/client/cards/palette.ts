import type { Disease } from '../../data/map.ts';
import type { RoleId } from '../../engine/types.ts';

export interface DiseaseStyle {
  readonly label: string;
  /** band and glyph fill */
  readonly base: string;
  readonly dark: string;
  readonly light: string;
  /** text colour that stays readable on `base` */
  readonly ink: string;
}

export const DISEASE_STYLE: Readonly<Record<Disease, DiseaseStyle>> = {
  blue: { label: 'Blue', base: '#2468c8', dark: '#12356b', light: '#8fbcf5', ink: '#ffffff' },
  yellow: { label: 'Yellow', base: '#f2c200', dark: '#7a5f00', light: '#fff0a0', ink: '#1d1600' },
  black: { label: 'Black', base: '#2a2a33', dark: '#0d0d12', light: '#8d8d9c', ink: '#ffffff' },
  red: { label: 'Red', base: '#cc2a26', dark: '#68100e', light: '#ff9d96', ink: '#ffffff' },
};

/** Pawn colours: bright, not neon, and checked by scripts/palette-check.mjs against the disease and flight-line colours (see docs/palette.md). */
export const ROLE_COLOUR: Readonly<Record<RoleId, string>> = {
  contingencyPlanner: '#7e54d4',
  dispatcher: '#c86f9f',
  medic: '#d29f65',
  operationsExpert: '#59cf78',
  quarantineSpecialist: '#7acdab',
  researcher: '#a9d454',
  scientist: '#b088dd',
  generalist: '#cf59cf',
};

export const EVENT_GOLD = { base: '#f0b429', dark: '#7a4a05', light: '#ffe08a', ink: '#2b1a00' } as const;

const channel = (v: number): number => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio of two #rrggbb colours */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** the more readable of near-white and near-black ink on `bg` */
export function inkOn(bg: string): string {
  return contrast(bg, '#ffffff') >= contrast(bg, '#14161c') ? '#ffffff' : '#14161c';
}

/** Seat colours for pawns, pulses and HUD: four colours that stay distinct from each other in every game, whatever roles are dealt. */
export const SEAT_COLOURS = ['#7e54d4', '#c86f9f', '#d29f65', '#59cf78'] as const;
export const seatColourOf = (index: number): string => SEAT_COLOURS[((index % 4) + 4) % 4]!;
