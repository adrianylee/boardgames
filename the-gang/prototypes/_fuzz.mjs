const {createSoloHeist} = await import('./solo.js');
const pick = a => a[Math.floor(Math.random() * a.length)];
const human = (t, v) => {
  const me = v.players[0], p = v.pending;
  switch (v.phase) {
    case 'prepare': if (!v.ready.includes('you')) return t.ready(); return;
    case 'pocket-choice': if (p.seat === 0) return t.send({type: 'joker-choice', card: p.choices.find(c => !c.joker).id}); return;
    case 'specialist-choice': if (p.seat === 0 || (['pass', 'mix'].includes(p.kind) && !p.responded)) return t.send({type: 'specialist-choice', card: me.pocket.find(c => c.id !== 'specialist-jack')?.id ?? me.pocket[0].id}); return;
    case 'dealer-offer': if (p.seat === 0) return t.send({type: 'dealer-offer', accept: Math.random() < .5}); return;
    case 'dealer-pick': if (p.seat === 0) return t.send({type: 'dealer-pick', cards: p.options.slice(0, p.count).map(c => c.id)}); return;
    case 'vote': if (!p.responded) return t.send({type: 'vote', position: Math.floor(Math.random() * p.positions)}); return;
    case 'guess': if (p.mayAnswer) return t.send({type: 'guess', value: pick(p.options)[0]}); return;
    case 'chips':
      if (!v.chips.some(c => c.owner === 0)) { const f = v.chips.find(c => c.owner === null); if (f) return t.claim(f.id); }
      if (v.chips.every(c => c.owner !== null) && v.exits.some(c => c.owner === null) && !v.exits.some(c => c.owner === 0)) return t.claimExit(v.exits.find(c => c.owner === null).id);
      return;
    case 'showdown': if (v.showdownSeat === 0) return t.reveal(); return;
    case 'heist-over': return t.nextHeist();
  }
};
const modes = ['base', 'advanced', 'professional', 'masterThief'], dealers = ['off', 1, 2, 3], pokers = ['holdem', 'omaha', 'stud', 'bananaSplit', 'voteOfChange'];
let ok = 0, refused = 0, phases = new Set();
for (const players of [4, 7, 10]) for (const mode of modes) for (const dealer of dealers) for (const poker of pokers) {
  const modules = {mode, dealer, poker, jokers: Math.random() < .5, tools: Math.random() < .5, vaults: Math.random() < .5, exitVariant: pick(['standard', 'mastermind', 'megaMastermind', 'easier'])};
  try {
    await new Promise((done, fail) => {
      let t; const guard = setTimeout(() => fail(Error(`stall ${players} ${JSON.stringify(modules)} phase=${t?.view.phase} pending=${JSON.stringify(t?.view.pending)}`)), 30000);
      try {
        t = createSoloHeist({players, pace: 0, modules, onChange(v) {
          phases.add(v.phase);
          if (v.phase === 'over') { clearTimeout(guard); return done(); }
          queueMicrotask(() => { try { human(t, v); } catch (e) { clearTimeout(guard); fail(Error(`${e.message} @ ${v.phase} ${JSON.stringify(modules)}`)); } });
        }});
      } catch (e) { clearTimeout(guard); if (/Dealer|deck has 52/.test(e.message)) { refused++; return done('refused'); } fail(e); }
    }).then(r => { if (r !== 'refused') ok++; });
  } catch (e) { console.log('FAIL', e.message); }
}
console.log({ok, refused, phases: [...phases].sort().join(',')});
process.exit(0);
