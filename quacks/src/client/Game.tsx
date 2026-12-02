import { useEffect, useRef, useState } from 'react';
import { COLOR_NAMES, DIE_LABEL, FORTUNES, PATIENTS, TRACK, WITCHES } from '../game/data.ts';
import type { DieFace } from '../game/data.ts';
import type { GameView, PublicPlayer } from '../game/view.ts';
import type { Lobby, RoomAction } from './room.ts';
import { Cauldron, TubeRack } from './art/Cauldron.tsx';
import { Token } from './art/tokens.tsx';
import { DecisionPanel, OwnedTokens, Shop } from './Decision.tsx';
import { Activity, Roster } from './Sidebar.tsx';
import { PHASES, PhaseBanner, currentPhaseKey, phaseSub } from './PhaseBanner.tsx';
import { EffectsStage, effectsThisRound, useEffectReel } from './EffectsReel.tsx';
import { SeatingRing, neighboursOf, relationTo } from './Seating.tsx';
import { ShopAside, ShopPreview } from './ShopPanels.tsx';
import { TokenKey } from './TokenKey.tsx';
import { TokenTipHost } from './TokenTip.tsx';
import { RulesModal } from './Rules.tsx';
import { BagIcon, Coin, Confetti, Icon, Star, colorOf, reducedMotion, usePrefs } from './ui.tsx';
import { play, vibrate } from './sound.ts';
import { ScoreBoard } from './ScoreBoard.tsx';

const pct = (value: number) => `${Math.round(value * 100)}%`;
const DIE_ICON: Record<DieFace, string> = { vp1: '★1', vp2: '★2', ruby: '💎', droplet: '💧', orange: '🎃' };

function FortuneCard({ id, onClose }: { id: string; onClose: () => void }) {
  const card = FORTUNES.find(entry => entry.id === id);
  if (!card) return null;
  return <div className="overlay" onClick={onClose} role="dialog" aria-label={`Fortune: ${card.name}`}>
    <div className={`fortune-card ${card.kind === 'round' ? 'round' : ''}`}>
      <span className="badge" style={{ background: '#ffffff22', color: '#fff' }}>{card.kind === 'now' ? 'Happens now' : 'Lasts this round'}</span>
      <div className="orb-big" />
      <div><h2>{card.name}</h2><p style={{ marginTop: 8, fontSize: 16 }}>{card.text}</p></div>
      <button className="small" onClick={onClose}>Got it</button>
    </div>
  </div>;
}

function RoundBar({ game, onFortune, onRules }: { game: GameView; onFortune: () => void; onRules: () => void }) {
  const fortune = FORTUNES.find(card => card.id === game.fortune);
  const key = currentPhaseKey(game);
  const phase = PHASES.find(entry => entry.key === key);
  const marks: Record<number, string> = { 2: '🥕', 3: '👻', 6: '⚪', 9: '🏁' };
  return <section className="panel round-bar">
    <h2 className="sr-only">Round {game.round} of 9</h2>
    <div className="flames" aria-label={`Round ${game.round} of 9`}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={`flame ${i + 1 < game.round ? 'done' : i + 1 === game.round ? 'now' : ''}`} title={`Round ${i + 1}`}>
        {i + 1}{marks[i + 1] && <span className="mark" aria-hidden="true">{marks[i + 1]}</span>}</span>)}
    </div>
    <div className="grow"><div className="phase-title">{game.phase === 'finished' ? 'Game over' : phase?.name}</div>
      <div className="muted small">{game.phase === 'finished' ? 'Thanks for brewing!' : phase && phaseSub(phase.key, game.round)}</div></div>
    {fortune && <button className="fortune-chip" onClick={onFortune} aria-label={`Fortune card: ${fortune.name}`}><span className="orb" />{fortune.name}</button>}
    <button className="icon" aria-label="Rules for this game" onClick={onRules}><Icon name="book" /></button>
    {game.phase !== 'finished' && <PhaseBanner game={game} />}
  </section>;
}

function PullStats({ game }: { game: GameView }) {
  const stats = game.me?.stats;
  if (!stats) return null;
  return <section className="stats-panel" aria-label="Pull odds">
    <div className="stat risk"><div className="label">Explode next draw</div><div className="value">{pct(stats.explodeNext)}</div><div className="meter"><i style={{ width: pct(stats.explodeNext) }} /></div></div>
    <div className="stat"><div className="label">Explode within 2</div><div className="value">{pct(stats.explodeWithinTwo)}</div><div className="meter"><i style={{ width: pct(stats.explodeWithinTwo) }} /></div></div>
    <div className="stat"><div className="label">Boomberries</div><div className="value">{stats.whiteTotal}<span className="muted small"> / {stats.limit}</span></div><div className="muted small">room for {Math.max(0, stats.room)}</div></div>
    <div className="stat"><div className="label">Next is a boomberry</div><div className="value">{pct(stats.whiteNext)}</div></div>
    <div className="stat"><div className="label">Avg. move</div><div className="value">{stats.averageMove.toFixed(1)}</div><div className="muted small">ruby next {pct(stats.rubyNext)}</div></div>
    <div className="stat"><div className="label">Stop now</div><div className="value"><Coin n={stats.stopMoney} /></div><div className="muted small"><Star n={stats.stopVp} /> points</div></div>
  </section>;
}

function BagStrip({ game, me }: { game: GameView; me?: PublicPlayer }) {
  if (!game.me || !me || game.phase === 'shop') return null;
  if (game.phase === 'brew') return <section className="panel">
    <div className="row"><h3 className="grow">Your bag</h3><span className="muted small">{me.bagCount} token{me.bagCount === 1 ? '' : 's'} left</span></div>
    <p className="muted small" style={{ marginTop: 6 }}>No peeking while you brew. Remember what you put in! You can review every token you own when the shop opens.</p>
  </section>;
  return <section className="panel"><OwnedTokens game={game} /></section>;
}

function ActionBar({ game, me, send, names }: { game: GameView; me: PublicPlayer; send: (action: RoomAction) => boolean; names: Map<string, string> }) {
  const priv = game.me!;
  const act = (type: string, extra: Record<string, unknown> = {}) => send({ type, version: game.version, ...extra });
  const witches = priv.witches.filter(w => w.available && (w.id === 's-whites' || w.id === 's-six'));
  const brewing = game.phase === 'brew' && me.status === 'brewing';
  const waitingNames = game.waitingOn.filter(id => id !== me.id).map(id => names.get(id) ?? 'someone');
  let status: React.ReactNode;
  if (game.phase === 'brew') {
    status = me.exploded ? '💥 Kaboom! Waiting for the others…' : me.status === 'done' ? `Done brewing. Waiting for ${waitingNames.join(', ') || 'the table'}…`
      : priv.queue.length ? 'Make your choice above.' : 'Draw a token or stop when you dare.';
  } else if (game.phase === 'shop') {
    status = game.shopTurn === me.id ? 'Your turn to shop!' : `${names.get(game.shopTurn ?? '') ?? 'Someone'} is shopping…`;
  } else if (game.phase === 'finished') status = 'The game is over.';
  else status = priv.queue.length ? 'Your choice is needed above.' : waitingNames.length ? `Waiting for ${waitingNames.join(', ')}…` : 'Resolving…';

  return <section className="action-bar sticky" aria-label="Your actions">
    {brewing && <>
      <button className="pink big draw-button" disabled={!priv.canDraw} onClick={() => { play('draw'); act('draw'); }}><BagIcon className="bag" />Draw</button>
      <button className="primary" disabled={!priv.canStop} onClick={() => { play('stop'); act('stop'); }}>Stop brewing</button>
      <button className="good" disabled={!priv.canFlask} onClick={() => { play('flask'); act('flask'); }} title="Return the boomberry you just placed">🧪 Use flask</button>
      {me.held.map(t => <button key={t.id} className="token-choice chip-button" disabled={!!priv.queue.length || me.exploded} onClick={() => act('place-held', { tokenId: t.id })} title="Place held token">
        <Token color={t.color} value={t.value} size={36} /><small>Place held</small></button>)}
      {me.laidOut.map(t => <button key={t.id} className="token-choice chip-button" disabled={!!priv.queue.length || me.exploded || me.stopped} onClick={() => act('place-laid', { tokenId: t.id })} title="Place laid-out token">
        <Token color={t.color} value={t.value} size={36} /><small>Laid out</small></button>)}
      {witches.map(w => <button key={w.id} className="small" disabled={!!priv.queue.length || me.exploded || me.stopped} onClick={() => act('witch', { witch: w.id })}>🪙 {WITCHES.find(entry => entry.id === w.id)!.name}</button>)}
    </>}
    <span className="status-text grow">{status}</span>
    {game.settings.cauldronSide === 'tubes' && game.phase !== 'finished' && <div className="segmented" role="group" aria-label="Which droplet moves">
      <button aria-pressed={priv.dropletTarget === 'cauldron'} onClick={() => act('droplet-target', { target: 'cauldron' })}>💧 Cauldron</button>
      <button aria-pressed={priv.dropletTarget === 'tube'} onClick={() => act('droplet-target', { target: 'tube' })}>🧪 Tubes</button>
    </div>}
  </section>;
}

function Results({ game, lobby, send }: { game: GameView; lobby: Lobby; send: (action: RoomAction) => boolean }) {
  const names = new Map(lobby.players.map(seat => [seat.id, seat]));
  const ranking = [...game.players].sort((a, b) => b.vp - a.vp || b.finalSpace - a.finalSpace);
  const ready = lobby.controls?.replayReady ?? [];
  const won = game.winners.includes(lobby.self);
  useEffect(() => { play(won ? 'win' : 'turn'); }, [won]);
  return <section className="panel results">
    {won && <Confetti />}
    <h2 style={{ fontSize: 30 }}>{game.winners.length > 1 ? 'A shared victory!' : `${names.get(game.winners[0])?.name ?? 'Someone'} brewed the best potions!`}</h2>
    <div className="podium">
      {ranking.map((player, index) => <div key={player.id} className={`place ${game.winners.includes(player.id) ? 'first' : ''}`} style={{ animationDelay: `${index * .12}s` }}>
        {game.winners.includes(player.id) && <span className="crown">👑</span>}
        <span className="dot" style={{ ['--c' as string]: colorOf(names.get(player.id)?.color).hex }} />
        <b>{names.get(player.id)?.name}</b>
        <span className="display" style={{ fontSize: 26 }}><Star n={player.vp} /></span>
        {game.settings.stats && <span className="muted small">{player.stats.draws} draws · {player.stats.explosions} 💥 · {player.stats.bonusRolls} 🎲</span>}
      </div>)}
    </div>
    <div className="row" style={{ justifyContent: 'center' }}>
      <button className="pink" onClick={() => send({ type: 'cheer' })}>🎉 Cheer</button>
      <button className="primary" disabled={ready.includes(lobby.self)} onClick={() => send({ type: 'rematch' })}>{ready.includes(lobby.self) ? `Ready (${ready.length}/${lobby.players.filter(seat => seat.online && !seat.bot).length})` : 'Play again'}</button>
    </div>
  </section>;
}

function MiniPots({ game, lobby, viewing, onView }: { game: GameView; lobby: Lobby; viewing: string; onView: (id: string) => void }) {
  const seats = new Map(lobby.players.map(seat => [seat.id, seat]));
  return <section className="panel mini-pots">
    <div className="mini-intro">
      <div className="grow"><h3 style={{ marginBottom: 8 }}>The other cauldrons</h3>
        <p className="muted small">Cauldrons are listed in seating order. Each card names the brewers sitting on either side of it.</p></div>
      <SeatingRing game={game} lobby={lobby} viewing={viewing} onView={onView} />
    </div>
    <div className="mini-grid">
      {game.players.map(player => {
        const seat = seats.get(player.id);
        const near = neighboursOf(game, player.id);
        const relation = relationTo(game, lobby.self, player.id);
        return <button key={player.id} className={`mini ${viewing === player.id ? 'viewing' : ''}`} onClick={() => onView(player.id)} aria-label={`View ${seat?.name}'s cauldron`}>
          <span className="head"><span className="dot" style={{ ['--c' as string]: colorOf(seat?.color).hex }} /><span className="mini-name">{seat?.name}{player.id === lobby.self && ' (you)'}</span>{player.exploded && ' 💥'}</span>
          <span className="mini-seat">
            {relation === 'left' && <span className="seat-tag left">Your left</span>}{relation === 'right' && <span className="seat-tag right">Your right</span>}{relation === 'both' && <span className="seat-tag left">Opponent</span>}
            {game.players.length > 2 && <span className="mini-nb" title="Sitting either side of this brewer"><i>Left</i> {seats.get(near.left)?.name} <i>Right</i> {seats.get(near.right)?.name}</span>}
          </span>
          <div className="pot"><Cauldron player={player} accent={colorOf(seat?.color).hex} compact round={game.round} live={false} /></div>
          <span className="muted small">{player.cauldron.length} token{player.cauldron.length === 1 ? '' : 's'} · 💥 {player.whiteTotal}/{player.limit}</span>
        </button>;
      })}
    </div>
  </section>;
}

export function GameTable({ lobby, send }: { lobby: Lobby; send: (action: RoomAction) => boolean }) {
  const game = lobby.game!;
  const { prefs } = usePrefs();
  const reduced = reducedMotion(prefs);
  const [viewing, setViewing] = useState(lobby.self);
  const [fortune, setFortune] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const [section, setSection] = useState<'players' | 'chat' | 'pots'>('players');
  const [dice, setDice] = useState<{ id: number; playerId: string; face: DieFace }[]>([]);
  const [stageView, setStageView] = useState<'auto' | 'pot' | 'board' | 'shop' | 'effects'>('auto');
  const [keyOpen, setKeyOpen] = useState(false);
  const [boardMoving, setBoardMoving] = useState(false);
  const reel = useEffectReel(game, reduced);
  const [boom, setBoom] = useState<{ id: number; playerId: string } | null>(null);
  const seenBoom = useRef<number | undefined>(undefined);
  const seenFortune = useRef<string | null | undefined>(undefined);
  const seenRoll = useRef<number | undefined>(undefined);
  const myTurnRef = useRef(false);
  const names = new Map(lobby.players.map(seat => [seat.id, seat.name]));
  const me = game.players.find(player => player.id === lobby.self);
  const shown = game.players.find(player => player.id === viewing) ?? me ?? game.players[0];
  const shownSeat = lobby.players.find(seat => seat.id === shown.id);

  useEffect(() => {
    const key = `${game.round}:${game.fortune}`;
    const revealed = game.events.findLast(event => event.kind === 'fortune');
    const fresh = seenFortune.current === undefined && revealed && game.serverNow - revealed.at < 8000;
    if (((seenFortune.current !== undefined && seenFortune.current !== key) || fresh) && game.fortune && game.phase !== 'finished') { setFortune(game.fortune); play('card'); }
    seenFortune.current = key;
  }, [game.round, game.fortune]);
  useEffect(() => {
    if (!fortune) return;
    const timer = setTimeout(() => setFortune(null), 6500);
    return () => clearTimeout(timer);
  }, [fortune]);

  useEffect(() => {
    const latest = game.rolls.at(-1)?.id;
    if (seenRoll.current !== undefined && latest !== undefined && latest > seenRoll.current) {
      const fresh = game.rolls.filter(roll => roll.id > seenRoll.current!);
      setDice(fresh);
      play('die');
      setTimeout(() => setDice([]), 3400);
    }
    seenRoll.current = latest ?? 0;
  }, [game.rolls]);

  const myTurn = !!game.me?.queue.length || game.shopTurn === lobby.self;
  useEffect(() => {
    if (myTurn && !myTurnRef.current && game.phase !== 'brew') play('turn');
    myTurnRef.current = myTurn;
  }, [myTurn, game.phase]);

  useEffect(() => { if (game.phase === 'brew') setViewing(lobby.self); }, [game.phase, game.round, lobby.self]);
  useEffect(() => { setStageView('auto'); }, [game.phase, game.round]);

  // An explosion is announced to the whole table, not just the brewer.
  useEffect(() => {
    const latest = game.events.findLast(event => event.kind === 'explode' && !!event.playerId);
    if (latest && seenBoom.current !== undefined && latest.id > seenBoom.current) {
      setBoom({ id: latest.id, playerId: latest.playerId! });
      play('boom');
      if (prefs.vibrate) vibrate([120, 50, 220]);
      if (!reduced) document.querySelector('main')?.animate([
        { transform: 'translate(0,0)' }, { transform: 'translate(-16px,8px) rotate(-1.2deg)' }, { transform: 'translate(14px,-9px) rotate(1.2deg)' },
        { transform: 'translate(-10px,-5px) rotate(-.6deg)' }, { transform: 'translate(8px,5px)' }, { transform: 'translate(-4px,2px)' }, { transform: 'translate(0,0)' },
      ], { duration: 800 });
    }
    seenBoom.current = Math.max(latest?.id ?? 0, seenBoom.current ?? 0);
  }, [game.events]);
  useEffect(() => {
    if (!boom) return;
    const timer = setTimeout(() => setBoom(null), 3300);
    return () => clearTimeout(timer);
  }, [boom]);

  const autoView = game.phase === 'shop' ? 'shop' : game.phase === 'evaluate' || game.phase === 'rubies' || game.phase === 'finished' ? 'board' : 'pot';
  const view = stageView === 'auto' ? (reel.scene ? 'effects' : autoView) : stageView;
  const effectKinds = effectsThisRound(game);
  const hideKey = view === 'board' && boardMoving;
  useEffect(() => {
    if (!keyOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setKeyOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [keyOpen]);
  const boomSeat = boom ? lobby.players.find(seat => seat.id === boom.playerId) : undefined;
  const myShop = game.shopTurn === lobby.self && me;
  const halo = game.phase === 'brew' ? (shown.cauldron.length ? Math.min(Math.max(...shown.cauldron.map(entry => entry.pos)) + 1, TRACK.length - 1) : null) : shown.finalSpace || null;
  const patient = PATIENTS.find(entry => entry.id === me?.patient);
  const witchNames = game.witches.map(id => WITCHES.find(witch => witch.id === id)!);

  const nearShown = neighboursOf(game, shown.id);
  const seatName = (id: string) => lobby.players.find(seat => seat.id === id)?.name ?? 'Someone';
  return <main className="game">
    <aside className={`game-key ${keyOpen ? 'open' : ''} ${hideKey ? 'away' : ''}`} aria-label="Token key panel" aria-hidden={hideKey || undefined}>
      <button className="icon ghost key-close" aria-label="Close the token key" onClick={() => setKeyOpen(false)}><Icon name="x" /></button>
      <TokenKey game={game} />
    </aside>
    <button className={`key-handle ${hideKey ? 'away' : ''}`} aria-expanded={keyOpen} aria-label={keyOpen ? 'Hide the token key' : 'Show the token key'} onClick={() => setKeyOpen(open => !open)}>
      <Icon name="eye" size={18} /><span>Key</span>
    </button>
    <div className="game-main">
      <RoundBar game={game} onFortune={() => game.fortune && setFortune(game.fortune)} onRules={() => setRules(true)} />
      {game.phase === 'finished' && <Results game={game} lobby={lobby} send={send} />}
      {me && <DecisionPanel game={game} me={me} send={send} />}

      {game.phase === 'shop' && me && <ShopAside game={game} />}
      <div className="segmented stage-tabs" role="group" aria-label="What the table shows">
        {game.phase === 'shop' && <button aria-pressed={view === 'shop'} onClick={() => setStageView('shop')}>Shop</button>}
        <button aria-pressed={view === 'pot'} onClick={() => setStageView('pot')}>Cauldron</button>
        <button aria-pressed={view === 'board'} onClick={() => setStageView('board')}>Scoreboard</button>
        {effectKinds.length > 0 && game.phase !== 'brew' && <button aria-pressed={view === 'effects'} onClick={() => setStageView('effects')}>Effects</button>}
      </div>
      <div className="stage-wrap">
        {!reduced && Array.from({ length: 10 }, (_, i) => <span key={i} className="bokeh" aria-hidden="true" style={{ width: 14 + (i * 37) % 46, height: 14 + (i * 37) % 46, left: `${(i * 61) % 100}%`, top: `${(i * 43) % 100}%`, background: ['#ff9cd0', '#a98bff', '#7fd3ff', '#ffe08a', '#9ff0c8'][i % 5], animationDelay: `${-i * .7}s` }} />)}
        {view === 'shop' ? <div className="stage-swap shop-backdrop" key="shop">
          {myShop ? <Shop game={game} me={me} mode="turn" onBuy={payload => send({ type: 'buy', version: game.version, payload })} />
            : me && <Shop game={game} me={me} mode="turn" spectating={names.get(game.shopTurn ?? '') ?? 'Someone'} onBuy={() => {}} />}
        </div> : view === 'effects' ? <div className="stage-swap" key={`fx-${reel.scene ?? 'all'}`}>
          <EffectsStage game={game} lobby={lobby} kinds={reel.scene ? [reel.scene] : effectKinds} onSkip={reel.scene ? reel.skip : undefined}
            step={reel.remaining > 1 ? `${reel.remaining - 1} more to come` : undefined} />
        </div> : view === 'board' ? <div className="stage-inner stage-swap" key="board"><ScoreBoard game={game} lobby={lobby} reduced={reduced} onMoving={setBoardMoving} /></div>
          : <div className="stage-inner stage-swap" key={`pot-${shown.id}`}>
          <div className="stage-head">
            <div className="stage-label"><span className="dot" style={{ ['--c' as string]: colorOf(shownSeat?.color).hex }} />{shown.id === lobby.self ? 'Your cauldron' : `${shownSeat?.name}'s cauldron`}
              {game.players.length > 2 ? <span className="stage-nb"><i>Left</i> {seatName(nearShown.left)}<i>Right</i> {seatName(nearShown.right)}</span>
                : <span className="stage-nb"><i>Opponent</i> {seatName(nearShown.left)}</span>}</div>
            <div className="stage-stats">
              <span className={`pill ${shown.whiteTotal >= shown.limit - 1 && !shown.exploded ? 'hot' : ''}`}>💥 {shown.whiteTotal} / {shown.limit}</span>
              {shown.exploded && <span className="pill hot">{shown.protectedExplosion ? 'Exploded (skull-protected)' : 'Exploded'}</span>}
              {shown.ratBonus > 0 && <span className="pill">🐭 +{shown.ratBonus}</span>}
              {halo !== null && <span className="pill good">{TRACK[halo][0]} <span className="coin" /> · {TRACK[halo][1]} ★</span>}
            </div>
          </div>
          <Cauldron player={shown} accent={colorOf(shownSeat?.color).hex} overflow={game.settings.overflow} round={game.round} halo={halo} reduced={reduced} live />
          {game.settings.cauldronSide === 'tubes' && <TubeRack position={shown.tube} />}
        </div>}
      </div>

      {me && game.phase !== 'finished' && <ActionBar game={game} me={me} send={send} names={names} />}
      <BagStrip game={game} me={me} />
      {game.phase === 'brew' && me && game.me && <ShopPreview game={game} me={me} />}
      {game.phase === 'brew' && prefs.stats && game.settings.stats && <PullStats game={game} />}
      {(patient || witchNames.length > 0) && <section className="panel">
        {patient && <p><b>Your patient — {patient.name}:</b> <span className="muted">{patient.text}</span> <span className="badge">Essence {me?.essence ?? 0}</span></p>}
        {witchNames.length > 0 && <div className="stack" style={{ marginTop: patient ? 10 : 0, gap: 6 }}>{witchNames.map(witch =>
          <p key={witch.id} className="small"><span className={`badge ${me?.witchUsed[witch.tier] ? '' : 'pink'}`} style={{ textTransform: 'capitalize' }}>{witch.tier}{me?.witchUsed[witch.tier] ? ' · used' : ''}</span> <b>{witch.name}:</b> <span className="muted">{witch.text}</span></p>)}</div>}
      </section>}
    </div>

    <aside className="game-side">
      <div className={`side-section ${section === 'players' ? 'open' : ''}`}><Roster lobby={lobby} game={game} viewing={shown.id} onView={id => { setViewing(id); setStageView('pot'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} send={send} /></div>
      <div className={`side-section ${section === 'chat' ? 'open' : ''}`}><Activity lobby={lobby} game={game} send={send} /></div>
      <div className={`side-section ${section === 'pots' ? 'open' : ''}`}><MiniPots game={game} lobby={lobby} viewing={shown.id} onView={id => { setViewing(id); setStageView('pot'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} /></div>
    </aside>

    <nav className="bottom-nav" aria-label="Table panels">
      <button aria-pressed={keyOpen} onClick={() => setKeyOpen(open => !open)}><Icon name="eye" />Key</button>
      <button aria-pressed={section === 'players'} onClick={() => setSection('players')}><Icon name="users" />Brewers</button>
      <button aria-pressed={section === 'chat'} onClick={() => setSection('chat')}><Icon name="chat" />Chat</button>
      <button aria-pressed={section === 'pots'} onClick={() => setSection('pots')}><Icon name="pot" />Cauldrons</button>
      <button onClick={() => setRules(true)}><Icon name="book" />Rules</button>
    </nav>

    {boom && <div className="boom-overlay" role="alert" key={boom.id}>
      <div className="boom-rays" aria-hidden="true" />
      {!reduced && Array.from({ length: 28 }, (_, k) => <span key={k} className="boom-spark" aria-hidden="true" style={{
        background: ['#FF6A8A', '#FFB347', '#FFE27A', '#B58CFF', '#8FE3FF', '#ffffff'][k % 6], width: 14 + (k % 5) * 6, height: 14 + (k % 5) * 6,
        ['--dx' as string]: `${Math.cos(k * 1.9) * (22 + (k * 13) % 30)}vmax`, ['--dy' as string]: `${Math.sin(k * 1.9) * (22 + (k * 13) % 30)}vmax`, animationDelay: `${(k % 6) * .04}s`,
      }} />)}
      <div className="boom-card">
        <div className="boom-word">BOOM!</div>
        <div className="boom-who"><span className="dot" style={{ ['--c' as string]: colorOf(boomSeat?.color).hex }} />
          {boom.playerId === lobby.self ? 'Your cauldron exploded!' : `${boomSeat?.name ?? 'Someone'}'s cauldron exploded!`}</div>
      </div>
    </div>}
    {fortune && <FortuneCard id={fortune} onClose={() => setFortune(null)} />}
    {rules && <RulesModal books={game.books} onClose={() => setRules(false)} />}
    <TokenTipHost game={game} />
    {dice.length > 0 && <div className="die-overlay" aria-live="polite">
      <div className="row" style={{ gap: 18 }}>{dice.slice(-4).map(roll => <div key={roll.id} className="die" title={DIE_LABEL[roll.face]}>
        <div><div style={{ fontSize: 34 }}>{DIE_ICON[roll.face]}</div><small>{names.get(roll.playerId)}</small></div></div>)}</div>
    </div>}
  </main>;
}
