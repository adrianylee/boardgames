/** Durations of the finale's beats, in milliseconds. */
export const FINALE = {
  /** The cities sit in view, and the winner's landmarks cheer, before the first missile appears. */
  start: 1200,
  /** A missile rises out of the winner's town square, assembling as it climbs. */
  spawn: 900,
  /** It hangs over the town with its engine lit before it fires. */
  hold: 250,
  /** Launch to impact on one losing city. */
  flight: 1300,
  /** After an impact, the next missile starts to rise. */
  gap: 450,
  /** After the last impact, the camera waits for the cloud to climb before it pulls back. */
  settle: 1500,
  /** The pull back to show the winner and every ruin. */
  zoom: 1800,
};

export interface Strike { spawnAt: number; launchAt: number; impactAt: number }

/** One missile per losing city, each rising only after the previous one has landed; times are from the finale's start. */
export function finaleTimeline(losers: number) {
  const strikes: Strike[] = [];
  let at = FINALE.start;
  for (let index = 0; index < losers; index++) {
    const launchAt = at + FINALE.spawn + FINALE.hold;
    const impactAt = launchAt + FINALE.flight;
    strikes.push({ spawnAt: at, launchAt, impactAt });
    at = impactAt + FINALE.gap;
  }
  const zoomAt = (strikes.at(-1)?.impactAt ?? FINALE.start) + FINALE.settle;
  return { strikes, zoomAt, end: zoomAt + FINALE.zoom };
}
