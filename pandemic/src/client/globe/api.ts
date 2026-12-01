// FROZEN CONTRACT. Globe worker implements mountGlobe; the table (HUD) worker consumes it.
import type { CityId } from '../../data/map.ts';
import type { GameEvent, GameView } from '../../engine/types.ts';

export interface GlobeCtx {
  /** cities the pending action may target; clickable and glowing */
  targets: ReadonlySet<CityId>;
  picked: CityId | null;
  /** pulses for selected hand cards, city -> player colour (css colour string) */
  cardPulses: ReadonlyMap<CityId, string>;
  /** cities whose newly placed cubes must stay hidden until released (animation director holds them back) */
  holdCubes: ReadonlyMap<CityId, Partial<Record<'blue' | 'yellow' | 'black' | 'red', number>>>;
}

export interface GlobeApi {
  onCity(city: CityId): void;
  onHover(city: CityId | null): void;
}

export type FlashKind = 'outbreak' | 'epidemic' | 'infect' | 'cure' | 'station' | 'treat';

export interface GlobeHandle {
  update(view: GameView, ctx: GlobeCtx): void;
  resize(): void;
  destroy(): void;
  focus(city: CityId): void;
  /** one-shot visual on a city (shockwave, flash) */
  flash(city: CityId, kind: FlashKind, colour?: string): void;
  /** travelling pulse from one city along its routes or a custom arc (outbreak chain, airlift, charter) */
  arc(from: CityId, to: CityId, kind: 'drive' | 'direct' | 'charter' | 'shuttle' | 'airlift' | 'outbreak'): Promise<void>;
  /** pad the free viewing area so HUD panels never cover the globe (px) */
  setInsets(insets: { top: number; right: number; bottom: number; left: number }): void;
}

export declare function mountGlobe(host: HTMLElement, api: GlobeApi): GlobeHandle;
export type { GameEvent };
