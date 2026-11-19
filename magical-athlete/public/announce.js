// Reads a batch of the race's event trail (S.race.fx) and finds every power that touched a racer
// another player controls, so the table can announce it. The engine does not say which power caused
// which effect, so this reads the order the engine writes the trail in, and CAUSES says which kinds of
// event each power can do to other racers:
//   - a power's burst is written when the power is announced, and its effects straight after, up to
//     the next burst, turn, roll or race end;
//   - point chips, trades, a blocked finish, Doppelgängster's dive and a changed die are written just before.
// Several bursts in a row (Gunk and Coach on one move) share the effects that follow them. A racer whose
// own power is in that run is acting for itself, so a Scoocher's scooch is never credited elsewhere.
((root) => {
  // Kinds: trip, bump, move (a push, not a main move), main (someone's main move), warp, swap, nomove,
  // out, pts, dice (a roll it forces after the burst), rolled (a die it changed before the burst), trade, block, recover.
  // Any power that shows a modifier (Gunk -1, Coach +1) counts as `main`.
  const CAUSES = { babayaga: 'trip', banana: 'trip', bigbaby: 'bump', centaur: 'move', cheerleader: 'move', duelist: 'move', flipflop: 'swap',
    hypnotist: 'warp', inchworm: 'nomove', kingtripper: 'trip', kraken: 'warp trip', lesaboteur: 'main', magicalathlete: 'warp trip move',
    mouth: 'out', partyanimal: 'move', critic: 'dice', diva: 'swap', doppelgangster: 'out', hotel: 'pts trip', bitemark: 'out',
    switcharoo: 'trade', thehose: 'trip', stickler: 'block', stunner: 'rolled', partypooper: 'rolled',
    paramedic: 'recover', conductor: 'move', mirrorball: 'move', chauffeur: 'move', tolltroll: 'move', taxcollector: 'pts move', swapmeet: 'swap',
    engineer: 'trip', pharmacist: 'move', prosecutor: 'dice trip', michael: 'trip' };
  const BOUNDARY = new Set(['power', 'turn', 'dice', 'end']);
  // Which racers an event acts on, and which kind it is.
  const TOUCHED = {
    move: (f) => [f.r, ...(f.riders ?? [])], warp: (f) => [f.r], swap: (f) => [f.a, f.b], trip: (f) => [f.r], out: (f) => [f.r], dice: (f) => [f.r],
    bump: (f) => [f.r], recover: (f) => [f.r], nomove: (f) => [f.r], block: (f) => [f.r], pts: (f) => (f.r ? [f.r] : []), trade: (f) => [f.a, f.b],
  };
  const kindOf = (f, after) => (f.t === 'move' ? (f.main ? 'main' : 'move') : f.t === 'dice' ? (after ? 'dice' : 'rolled') : f.t);
  const causes = (p) => new Set([...(CAUSES[p.p] ?? '').split(' ').filter(Boolean), ...(p.d ? ['main'] : [])]);
  const lead = (f) => f.t === 'pts' || f.t === 'trade' || f.t === 'block' || (f.t === 'out' && f.src === 'dive') || f.t === 'gain' || f.t === 'dice';

  // batch: fx in trail order. owners: racer key -> player index when the batch starts.
  // Returns one entry per announced power: { q, r, p, d, owner, owners, effects: [{ t, keys, f }] }.
  function hits(batch, owners) {
    const own = { ...owners }, out = [];
    for (let i = 0; i < batch.length; i++) {
      const f = batch[i];
      if (f.t === 'trade') [own[f.a], own[f.b]] = [own[f.b], own[f.a]];
      if (f.t !== 'power' || (i > 0 && batch[i - 1].t === 'power')) continue;
      let end = i;
      while (batch[end + 1]?.t === 'power') end++;
      const run = batch.slice(i, end + 1), actors = new Set(run.map((x) => x.r)), owner = { ...own }, effects = [];
      for (let k = i - 1; k >= 0 && lead(batch[k]); k--) effects.unshift({ f: batch[k], after: false });
      // Owners from before a trade in the lead-in, so a Switcharoo names who held each racer.
      for (const { f: e } of effects.slice().reverse()) if (e.t === 'trade') [owner[e.a], owner[e.b]] = [owner[e.b], owner[e.a]];
      let k = end + 1;
      for (; k < batch.length && !BOUNDARY.has(batch[k].t); k++) effects.push({ f: batch[k], after: true });
      if (batch[k]?.t === 'dice' && k === end + 1) effects.push({ f: batch[k], after: true });
      for (const p of run) {
        const mine = owner[p.r], can = causes(p), touched = [];
        for (const { f: e, after } of effects) {
          const t = kindOf(e, after);
          if (!can.has(t) || (t === 'pts' && e.why !== 'rent' && e.why !== p.p)) continue;
          const keys = TOUCHED[e.t](e).filter((x) => x && !actors.has(x) && owner[x] !== undefined && owner[x] !== mine);
          if (keys.length) touched.push({ t, keys: [...new Set(keys)], f: e });
        }
        if (touched.length) out.push({ q: p.q, r: p.r, p: p.p, d: p.d, owner: mine, owners: owner, effects: touched });
      }
    }
    return out;
  }

  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
  const plural = (n, w) => `${n} ${w}${Math.abs(n) === 1 ? '' : 's'}`;
  // name(key, owner) -> "Ada's Hare", with the player who held the racer when the power hit.
  // Returns the sentence under the banner's headline. Effects of one kind are told together.
  function sentence(hit, name) {
    const groups = new Map();
    for (const e of hit.effects) {
      const f = e.f, back = f.path && f.path[0] < f.from, id = e.t === 'move' || e.t === 'main' ? e.t + (back ? '-' : '+') + f.path.length : e.t === 'warp' ? 'warp' + f.to : e.t === 'pts' ? 'pts' + f.n : e.t;
      const g = groups.get(id) ?? groups.set(id, { e, keys: [] }).get(id);
      for (const k of e.keys) if (!g.keys.includes(k)) g.keys.push(k);
    }
    return [...groups.values()].map(({ e, keys }) => {
      const who = list(keys.map((k) => name(k, hit.owners[k]))), f = e.f, back = f.path && f.path[0] < f.from;
      if (e.t === 'main' && hit.d) return `${hit.d > 0 ? '+' : ''}${hit.d} to ${who}'s move`;
      if (e.t === 'main' || e.t === 'move') return back ? `sends ${who} back ${f.path.length}` : `moves ${who} ${f.path.length}`;
      if (e.t === 'pts') return f.n < 0 ? `takes ${plural(-f.n, 'point')} from ${who}` : `gives ${who} ${plural(f.n, 'point')}`;
      if (e.t === 'rolled') return f.void ? `makes ${who} reroll a ${f.dice.join(', ')}` : `turns ${who}'s roll into ${f.dice.join(', ')}`;
      return { warp: `warps ${who} to space ${f.to}`, swap: `swaps places with ${who}`, trip: `trips ${who}`, out: `knocks ${who} out of the race`,
        bump: `bumps ${who} back`, recover: `gets ${who} back up`, nomove: `stops ${who}'s move`, block: `blocks ${who} at the line`, trade: `trades racers with ${who}`, dice: `makes ${who} reroll` }[e.t];
    }).join(', then ');
  }
  const WHY = { duel: 'in the duel', hose: 'for Power Wash', nemesis: 'too', showoff: 'again', mystery: 'on the mystery trampoline', jackpot: 'for the jackpot', flip: 'with the die flipped', objection: 'for the objection' };
  // A roll: "Ada's Blunderdog rolls 4". On Dicey Dunes: "rolls 2, 5 on an oasis and keeps 5".
  function rollLine(f, name) {
    const dice = f.dice.join(', ');
    if (f.pool) return `${name(f.r)} rolls ${f.pool.join(', ')} ${f.keep === 'high' ? 'on an oasis' : 'on a dune'} and keeps ${dice}${f.void ? ' (rerolled)' : ''}`;
    return `${name(f.r)} rolls ${dice}${WHY[f.why] ? ' ' + WHY[f.why] : ''}${f.was != null ? ` (the move was a ${f.was})` : ''}${f.void ? ' (rerolled)' : ''}`;
  }
  root.MAAnnounce = { hits, sentence, rollLine, CAUSES };
})(typeof window !== 'undefined' ? window : globalThis);
