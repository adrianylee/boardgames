import { useEffect, useRef, useState } from 'react';
import type { GameView, PublicPlayer } from '../game/view.ts';
import type { Lobby, RoomAction } from './room.ts';
import { Icon, colorOf, Ruby, Star } from './ui.tsx';

export const PHASES = [
  { key: 'fortune', name: 'Fortune teller', sub: 'Reveal a card' },
  { key: 'brew', name: 'Brew potions', sub: 'Everyone draws at once' },
  { key: 'distill', name: 'Distill essence', sub: 'Alchemists only' },
  { key: 'die', name: 'Bonus die', sub: 'Furthest safe brewer rolls' },
  { key: 'effects', name: 'Spiders, ghosts, moths', sub: 'Green → purple → black' },
  { key: 'rubies', name: 'Bonus rubies', sub: 'Gem on your final space' },
  { key: 'score', name: 'Score', sub: 'Points and money' },
  { key: 'shop', name: 'Shop', sub: 'Clockwise from the start player' },
  { key: 'spend', name: 'Spend rubies', sub: 'Refill flask or move droplet' },
  { key: 'rats', name: 'Rats', sub: 'Catch-up for next round' },
] as const;

export function currentPhaseKey(game: GameView) {
  if (game.phase === 'patients' || game.phase === 'fortune') return 'fortune';
  if (game.phase === 'brew') return 'brew';
  if (game.phase === 'evaluate') {
    if (game.stage === 'distill') return game.settings.alchemists ? 'distill' : 'die';
    if (game.stage === 'die') return 'die';
    if (game.stage === 'green' || game.stage === 'purple') return 'effects';
    return 'score';
  }
  if (game.phase === 'shop') return 'shop';
  if (game.phase === 'rubies') return 'spend';
  return game.phase === 'finished' ? 'done' : 'rats';
}

export function PhaseAid({ game }: { game: GameView }) {
  const now = currentPhaseKey(game);
  const index = PHASES.findIndex(phase => phase.key === now);
  return <section className="panel aid" aria-label="Round order">
    <div className="row"><h2 className="grow">Round {game.round} of 9</h2>{game.phase === 'finished' && <span className="badge good">Game over</span>}</div>
    <ol>
      {PHASES.map((phase, i) => <li key={phase.key} className={`${i === index ? 'now' : i < index ? 'past' : ''} ${phase.key === 'distill' && !game.settings.alchemists ? 'skip' : ''}`}
        aria-current={i === index ? 'step' : undefined}>
        <span>{phase.name}<span className="sub">{phase.key === 'shop' && game.round === 9 ? 'Final round: buy victory points' : phase.key === 'spend' && game.round === 9 ? '2 rubies → 1 VP' : phase.sub}</span></span>
      </li>)}
    </ol>
  </section>;
}

function stateTag(player: PublicPlayer, game: GameView) {
  if (game.phase === 'brew') {
    if (player.exploded) return <span className="state-tag boom">Exploded</span>;
    if (player.status === 'done' || player.stopped) return <span className="state-tag done">Stopped</span>;
    return <span className="state-tag brewing">Brewing</span>;
  }
  if (game.waitingOn.includes(player.id)) return <span className="state-tag wait">{game.phase === 'shop' ? 'Shopping' : 'Deciding'}</span>;
  if (player.exploded && game.phase !== 'fortune') return <span className="state-tag boom">Exploded</span>;
  return null;
}

export function Roster({ lobby, game, viewing, onView, send }: {
  lobby: Lobby; game: GameView; viewing: string; onView: (id: string) => void; send: (action: RoomAction) => boolean;
}) {
  const seats = new Map(lobby.players.map(seat => [seat.id, seat]));
  const [rung, setRung] = useState<string | null>(null);
  const leader = Math.max(...game.players.map(player => player.vp));
  return <section className="panel" aria-label="Brewers">
    <h2>Brewers</h2>
    <p className="muted small roster-note">Seating order, clockwise. Each brewer's left neighbour is the next one down the list.</p>
    <div className="roster">
      {game.players.map((player, index) => {
        const seat = seats.get(player.id);
        const color = colorOf(seat?.color);
        const waiting = game.waitingOn.includes(player.id);
        return <div key={player.id} className={`brewer ${viewing === player.id ? 'viewing' : ''} ${waiting && game.phase !== 'brew' ? 'waiting' : ''}`}
          role="button" tabIndex={0} onClick={() => onView(player.id)} onKeyDown={event => { if (event.key === 'Enter') onView(player.id); }}
          aria-label={`View ${seat?.name ?? 'brewer'}'s cauldron`}>
          <span className="seat-no" title={`Seat ${index + 1}`}><span className={`dot ${seat?.online ? '' : 'off'}`} style={{ ['--c' as string]: color.hex }} /><b>{index + 1}</b></span>
          <div style={{ minWidth: 0 }}>
            <div className="name">{seat?.name ?? 'Brewer'}{player.id === lobby.self && <span className="muted small">(you)</span>}
              {player.id === game.startPlayerId && <span title="Start player" aria-label="Start player">🔥</span>}
              {player.vp === leader && leader > 0 && <span title="Leader" aria-label="Leader">👑</span>}
              {stateTag(player, game)}</div>
            <div className="meta">
              <span title="Rubies"><Ruby n={player.rubies} /></span>
              <span title="Flask">{player.flask ? '🧪 full' : '⚗️ empty'}</span>
              {game.phase === 'brew' && <span title="Boomberries">💥 {player.whiteTotal}/{player.limit}</span>}
              <span title="Tokens in bag">👜 {player.bagCount}</span>
              {player.ratBonus > 0 && <span title="Rat bonus this round">🐭 +{player.ratBonus}</span>}
              {game.settings.alchemists && <span title="Essence">✨ {player.essence}</span>}
            </div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {waiting && player.id !== lobby.self && game.phase !== 'finished' && <button className="nudge-btn ghost" aria-label={`Nudge ${seat?.name}`} title="Nudge"
              onClick={event => { event.stopPropagation(); if (send({ type: 'nudge', target: player.id })) { setRung(player.id); setTimeout(() => setRung(null), 1800); } }}>
              <Icon name="bell" size={18} className={rung === player.id ? 'ringing' : ''} />
            </button>}
            <span className="vp-big"><Star n={player.vp} /></span>
          </div>
        </div>;
      })}
    </div>
  </section>;
}

export function ChatPanel({ lobby, send }: { lobby: Lobby; send: (action: RoomAction) => boolean }) {
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => { feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: 'smooth' }); }, [lobby.chat.length]);
  return <section className="panel" aria-label="Chat">
    <h2>Chat</h2>
    <ChatFeed lobby={lobby} feedRef={feed} />
    <ChatForm send={send} />
  </section>;
}

function ChatFeed({ lobby, feedRef }: { lobby: Lobby; feedRef: React.RefObject<HTMLDivElement | null> }) {
  return <div className="feed" role="log" aria-label="Chat messages" ref={feedRef}>
    {!lobby.chat.length && <p className="muted small">Say hello to the table.</p>}
    {lobby.chat.map(message => {
      const seat = lobby.players.find(entry => entry.id === message.playerId);
      return <div className="msg" key={message.id} style={{ ['--c' as string]: colorOf(seat?.color).hex }}>
        <span className="who">{message.name ?? seat?.name ?? 'Brewer'}:</span> {message.text}
      </div>;
    })}
  </div>;
}

function ChatForm({ send }: { send: (action: RoomAction) => boolean }) {
  return <form className="chat-form" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const text = String(new FormData(form).get('text') ?? '').trim();
    if (text && send({ type: 'chat', text })) form.reset();
  }}>
    <input name="text" aria-label="Chat message" placeholder="Brew some banter…" maxLength={400} autoComplete="off" />
    <button className="primary small" aria-label="Send message">Send</button>
  </form>;
}

export function Activity({ lobby, game, send }: { lobby: Lobby; game: GameView; send: (action: RoomAction) => boolean }) {
  const [tab, setTab] = useState<'chat' | 'log' | 'table'>('chat');
  const feed = useRef<HTMLDivElement>(null);
  const seenChat = useRef(lobby.chat.length);
  const unreadChat = tab !== 'chat' && lobby.chat.length > seenChat.current;
  if (tab === 'chat') seenChat.current = lobby.chat.length;
  useEffect(() => { feed.current?.scrollTo({ top: feed.current.scrollHeight }); }, [lobby.chat.length, game.events.length, tab]);
  const names = new Map(lobby.players.map(seat => [seat.id, seat]));
  const vote = lobby.controls?.vote;
  const waiting = game.waitingOn.filter(id => id !== lobby.self);
  return <section className="panel" aria-label="Table activity">
    <div className="tabs" role="tablist">
      <button aria-pressed={tab === 'chat'} onClick={() => setTab('chat')}>Chat{unreadChat && <span className="unread" />}</button>
      <button aria-pressed={tab === 'log'} onClick={() => setTab('log')}>Game log</button>
      <button aria-pressed={tab === 'table'} onClick={() => setTab('table')}>Table{vote && <span className="unread" />}</button>
    </div>
    {tab === 'chat' && <><ChatFeed lobby={lobby} feedRef={feed} /><ChatForm send={send} /></>}
    {tab === 'log' && <div className="feed" role="log" aria-label="Game events" ref={feed}>
      {game.events.map(event => {
        const seat = event.playerId ? names.get(event.playerId) : undefined;
        return <div key={event.id} className={`msg ${seat ? '' : 'system'}`} style={seat ? { ['--c' as string]: colorOf(seat.color).hex } : undefined}>
          {seat && <span className="who">{seat.name} </span>}{event.text}
        </div>;
      })}
    </div>}
    {tab === 'table' && <div className="stack">
      {vote ? <div className="setting">
        <h4>{vote.kind === 'end' ? 'End the game now?' : `Move ${names.get(vote.target ?? '')?.name ?? 'a brewer'} along?`}</h4>
        <p className="hint">{names.get(vote.initiator)?.name} called the vote. {vote.kind === 'skip' ? 'Their open choices get the most passive answer and they stop brewing.' : 'Final scores are taken as they stand.'}</p>
        {vote.target !== lobby.self && <div className="row">
          <button className={vote.ballots[lobby.self] === true ? 'good small' : 'small'} onClick={() => send({ type: 'vote-cast', voteId: vote.id, yes: true })}>Yes</button>
          <button className={vote.ballots[lobby.self] === false ? 'danger small' : 'small'} onClick={() => send({ type: 'vote-cast', voteId: vote.id, yes: false })}>No</button>
        </div>}
      </div> : <>
        <p className="muted small">Table votes need a majority of connected brewers.</p>
        {waiting.map(id => <button key={id} disabled={game.phase === 'finished'} onClick={() => send({ type: 'vote-start', kind: 'skip', target: id })}>
          <Icon name="vote" size={18} />Vote to move {names.get(id)?.name} along</button>)}
        <button className="danger" disabled={game.phase === 'finished'} onClick={() => { if (confirm('Start a vote to end the game with the current scores?')) send({ type: 'vote-start', kind: 'end' }); }}>Vote to end the game</button>
      </>}
      {lobby.controls?.result && <p className="badge">{lobby.controls.result.text}</p>}
    </div>}
  </section>;
}
