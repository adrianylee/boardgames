// Modifier rows: the Generalist, scars, upgrades, relationships, and the `legacy` row (disease mutations, COdA-403,
// panic-level restrictions, legacy movement) that applies to every player of a legacy game. Texts: Restart Labels.pdf.
// Effects that are not a fold over one player (turn start, epidemics, moves, outbreaks) live in hooks.ts and moves.ts.
import type { CityId, Disease } from '../../data/map.ts';
import type { MutationId } from '../../legacy/ids.ts';
import { getPlayer, mustPlayer } from '../board.ts';
import { LEGACY_ROW, registerRow } from '../extensions.ts';
import type { Action, GameState, PlayerId } from '../types.ts';
import { moveForbidden, moveOf } from './moves.ts';
import { RIOTING, fadedFigures, panicOf, partners, related } from './state.ts';

export const mutated = (g: GameState, d: Disease, m: MutationId): boolean => !!g.diseaseLegacy?.[d]?.mutations.includes(m);
export const codaOf = (g: GameState, d: Disease) => g.diseaseLegacy?.[d]?.coda ?? null;

type LegacyArgs = { city?: CityId; disease?: Disease; other?: PlayerId };
const largs = (a: Action): LegacyArgs => (a.t === 'legacy' ? ((a.args ?? {}) as LegacyArgs) : {});

/** The city and disease a Treat Disease action works on (plain Treat, or Local Connections' adjacent treat). */
export function treatTarget(g: GameState, actor: PlayerId, a: Action): { city: CityId; disease: Disease } | null {
  if (a.t === 'treat') return { city: mustPlayer(g, actor).city, disease: a.disease };
  const x = largs(a);
  if (a.t === 'legacy' && a.id === 'treatAdjacent' && x.city && x.disease) return { city: x.city, disease: x.disease };
  return null;
}

function curedDisease(a: Action): Disease | null {
  if (a.t === 'cure') return a.disease;
  if (a.t === 'legacy' && a.id === 'cureMutated') return largs(a).disease ?? null;
  return null;
}

function researchStationSite(g: GameState, actor: PlayerId, a: Action): CityId | null {
  if (a.t === 'buildStation' || (a.t === 'legacy' && a.id === 'formidableBuild')) return mustPlayer(g, actor).city;
  if (a.t === 'playEvent' && a.event === 'governmentGrant') return a.args?.city ?? null;
  return null;
}

const legacyId = (a: Action): string | null => (a.t === 'legacy' ? a.id : null);

registerRow({ id: 'generalist', actionsPerTurn: (v) => v + 1 });

registerRow({
  id: LEGACY_ROW,
  cardsToCure: (v, c) => (mutated(c.g, c.disease, 'easierAgents') ? v - 1 : v),
  treatCount: (v, c) => (mutated(c.g, c.disease, 'suppressed') ? Infinity : v),
  actionCost: (v, c) => {
    const t = treatTarget(c.g, c.p.id, c.action);
    return t && codaOf(c.g, t.disease) === 'coda403a' ? v + 1 : v;
  },
  forbid: ({ g, p, action }) => {
    const m = moveOf(g, p.id, action);
    const pawn = m && getPlayer(g, m.pawn);
    if (m && pawn) {
      const why = moveForbidden(g, m, pawn.city);
      if (why) return why;
    }
    const t = treatTarget(g, p.id, action);
    const tc = t && codaOf(g, t.disease);
    if (tc && tc !== 'coda403a') return `${tc}: this disease cannot be treated`;
    const cured = curedDisease(action);
    if (cured && codaOf(g, cured)) return `${codaOf(g, cured)}: this disease cannot be cured`;
    const site = researchStationSite(g, p.id, action);
    if (site && panicOf(g, site) >= RIOTING) return 'a research station cannot be built in a rioting, collapsing or fallen city';
    return null;
  },
});

// ---------- scars ----------
registerRow({ id: 'insomniac', handLimit: (v) => v - 1 });
registerRow({ id: 'overcautious', cardsToCure: (v) => v + 1 });
registerRow({
  id: 'intimidated',
  actionCost: (v, c) => {
    const t = treatTarget(c.g, c.p.id, c.action);
    return t && panicOf(c.g, t.city) >= RIOTING ? v + 1 : v;
  },
});
registerRow({
  id: 'terrified',
  actionCost: (v, c) => {
    const m = moveOf(c.g, c.p.id, c.action);
    return m?.mode === 'drive' && m.payer === c.p.id && fadedFigures(c.g, m.to) > 0 ? v + 1 : v;
  },
});
registerRow({ id: 'feeble', actionCost: (v, c) => (legacyId(c.action) === 'quarantine' ? v + 1 : v) });
registerRow({
  id: 'paranoid',
  forbid: ({ p, action }) => {
    const other = action.t === 'share' ? action.other : legacyId(action) === 'coworkerShare' ? largs(action).other : undefined;
    return other && !related(p, other) ? 'Paranoid: you may only Share Knowledge with someone you have a relationship with' : null;
  },
});
registerRow({
  id: 'monophobic',
  forbid: ({ g, p, action }) =>
    legacyId(action) === 'search' && !g.players.some((q) => q.id !== p.id && !q.lost && q.city === p.city)
      ? 'Monophobic: you may not Search unless someone else is in the same city'
      : null,
});
registerRow({ id: 'indecisive', forbid: ({ action }) => (legacyId(action) === 'buildRoadblocks' ? 'Indecisive: you may not do the Build Roadblock action' : null) });
registerRow({ id: 'fearOfNeedles', forbid: ({ action }) => (legacyId(action) === 'vaccinate' ? 'Fear of Needles: you cannot do the Vaccinate action' : null) });
registerRow({ id: 'pyrophobic', forbid: ({ action }) => (legacyId(action) === 'sabotage' ? 'Pyrophobic: you may not take the Sabotage action' : null) });

// ---------- upgrades ----------
registerRow({ id: 'archiveAccess', handLimit: (v) => v + 1 });
registerRow({ id: 'hacker', handLimit: (v) => v + 1 });

// ---------- relationships ----------
registerRow({
  id: 'relationship:family',
  actionsPerTurn: (v, c) => (partners(c.g, c.p, 'family').some((q) => q.city === c.p.city) ? v + 1 : v),
});
