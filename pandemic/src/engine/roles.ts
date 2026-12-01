// Base role abilities as rows. Registered once at import; the core never names a role.
import { NEIGHBORS } from '../data/map.ts';
import { registerRow } from './extensions.ts';

registerRow({
  id: 'core',
  // A cured disease is cleaned out of a city by one Treat.
  treatCount: (v, c) => (c.g.cures[c.disease] === 'uncured' ? v : Infinity),
});

registerRow({ id: 'contingencyPlanner', abilities: ['contingencyTake'] });

registerRow({ id: 'dispatcher', abilities: ['dispatcherMove'] });

registerRow({
  id: 'medic',
  treatCount: () => Infinity,
  autoTreat: (c) => c.g.cures[c.disease] !== 'uncured',
  blocksCubes: (c) => c.p.city === c.city && c.g.cures[c.disease] !== 'uncured',
});

registerRow({ id: 'operationsExpert', abilities: ['opsMove'], buildNeedsCard: () => false });

registerRow({
  id: 'quarantineSpecialist',
  blocksCubes: (c) => c.city === c.p.city || NEIGHBORS[c.p.city].includes(c.city),
});

registerRow({ id: 'researcher', giveAnyCard: () => true });

registerRow({ id: 'scientist', cardsToCure: (v) => v - 1 });
