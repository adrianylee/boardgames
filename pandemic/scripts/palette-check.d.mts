export declare const LIMITS: { minDeltaE: number; sat: number[]; light: number[]; minContrast: number };
export declare function deltaE(a: string, b: string): number;
export declare function deltaE2000(a: string, b: string): number;
export declare function avoidSet(): Map<string, string>;
export interface PaletteReport {
  rows: Array<{ role: string; hex: string; h: number; s: number; l: number; minAvoid: { de: number; name: string }; minContrast: number }>;
  pairs: Array<{ a: string; b: string; de: number; de2000: number }>;
  problems: string[];
  avoidCount: number;
  minPair: number;
  minSeatPair: number;
}
export declare function checkPalette(roles?: Record<string, string>, seats?: readonly string[]): PaletteReport;
