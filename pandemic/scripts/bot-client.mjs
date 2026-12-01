// Dev helper: joins a room as a bot and plays random legal moves when the game waits on it.
const [code, name = 'Bot', base = 'http://127.0.0.1:8963'] = process.argv.slice(2);
const res = await fetch(`${base}/api/${code}/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
const { token, id, error } = await res.json();
if (error) throw new Error(error);
console.log('joined', code, name, 'seat', id);
const ws = new WebSocket(`${base.replace('http', 'ws')}/api/${code}/socket?token=${token}`);
let busy = false;
ws.onopen = () => setInterval(() => ws.send('ping'), 20000);
ws.onmessage = async (m) => {
  if (typeof m.data !== 'string' || m.data === 'pong') return;
  const msg = JSON.parse(m.data);
  if (msg.type !== 'state') return;
  const s = msg.state;
  if (s.phase === 'lobby' && s.opts?.roleMode !== 'random') {
    const taken = new Set((s.draft?.taken ?? []));
    const me = s.players[s.you];
    if (!me?.role && (s.opts.roleMode === 'choose' || s.draft?.turn === s.you)) {
      const roles = ['medic', 'scientist', 'researcher', 'dispatcher', 'operationsExpert', 'quarantineSpecialist', 'contingencyPlanner'];
      const role = roles.find((r) => !taken.has(r) && !s.players.some((p) => p.role === r));
      if (role) ws.send(JSON.stringify({ type: 'pickRole', role }));
    }
  }
  if (s.phase !== 'game' || !s.game || busy) return;
  const opts = (s.game.options ?? []).filter((o) => !/event|playEvent/.test(o.action.t));
  if (s.game.status !== 'playing' || !opts.length) return;
  busy = true;
  await new Promise((r) => setTimeout(r, 900));
  const pick = opts.find((o) => o.action.t === 'cure') ?? opts.find((o) => o.action.t === 'treat') ?? opts[Math.floor(Math.random() * opts.length)];
  ws.send(JSON.stringify({ type: 'act', action: pick.action }));
  busy = false;
};
ws.onclose = (e) => { console.log('closed', e.code); process.exit(0); };
