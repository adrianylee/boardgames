import { useState } from 'react';
import { BOOK_TEXT, COLOR_NAMES, LOCO_BOOKS, MAX_PLAYERS, PLAYER_COLORS, costOf } from '../game/data.ts';
import type { Books, Color } from '../game/data.ts';
import type { RoomSettings } from '../worker/game-commands.ts';
import type { Lobby, RoomAction } from './room.ts';
import { Token } from './art/tokens.tsx';
import { Icon } from './ui.tsx';
import { ChatPanel } from './Sidebar.tsx';

const BOOK_COLORS = ['blue', 'red', 'yellow', 'green', 'purple'] as const;

function previewBooks(settings: RoomSettings): { books: Books | null; label: string } {
  if (settings.bookSet === 'random') return { books: null, label: 'A random set is chosen when the game starts.' };
  if (settings.bookSet === 'custom') return { books: { ...settings.books, loco: null }, label: 'Custom mix' };
  const set = settings.bookSet;
  return { books: { blue: set, red: set, yellow: set, green: set, purple: set, black: set >= 5 ? set as 5 | 6 : 0, loco: null }, label: `Set ${set}` };
}

export function LobbyView({ lobby, roomId, send }: { lobby: Lobby; roomId: string; send: (action: RoomAction) => boolean }) {
  const host = lobby.hostId === lobby.self;
  const me = lobby.players.find(seat => seat.id === lobby.self)!;
  const settings = lobby.settings;
  const online = lobby.players.filter(seat => seat.online).length;
  const full = lobby.players.length >= MAX_PLAYERS;
  const [copied, setCopied] = useState(false);
  const update = (patch: Partial<RoomSettings>) => send({ type: 'settings', settings: { ...settings, ...patch } });
  const preview = previewBooks(settings);
  const link = `${location.origin}/room/${roomId}`;

  return <main className="lobby">
    <div className="stack">
      <section className="panel">
        <div className="invite">
          <div><p className="muted small">Room code</p><span className="room-code">{roomId}</span></div>
          <div className="grow" />
          <button className="primary" onClick={async () => {
            try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { prompt('Copy this invite link', link); }
          }}><Icon name="link" />{copied ? 'Link copied' : 'Copy invite link'}</button>
          {'share' in navigator && <button onClick={() => navigator.share({ title: 'Quacks All In', text: 'Come brew with me!', url: link }).catch(() => {})}>Share</button>}
        </div>
      </section>

      <section className="panel">
        <div className="row"><h2 className="grow">Brewers <span className="muted">{lobby.players.length}/{MAX_PLAYERS}</span></h2>{host && <span className="badge">You're the host</span>}</div>
        <div className="seat-list">
          {lobby.players.map((seat, index) => {
            const color = PLAYER_COLORS[seat.color];
            return <div className="seat" key={seat.id}>
              <span className={`dot ${seat.online ? '' : 'off'}`} style={{ ['--c' as string]: color.hex }} />
              <span className="name grow">{seat.name}{seat.id === lobby.self && ' (you)'}</span>
              <span className="muted small">{color.name}</span>
              {seat.id === lobby.hostId && <span className="badge pink">Host</span>}
              {seat.bot && <span className="badge">Bot · {seat.bot === 'hard' ? 'Hard' : 'Normal'}</span>}
              {!seat.online && <span className="badge warn">Away</span>}
              {host && <>
                <button className="icon ghost small" aria-label={`Move ${seat.name} up`} disabled={index === 0 || (index === 1 && !!seat.bot)} onClick={() => send({ type: 'seat', playerId: seat.id, direction: 'up' })}><Icon name="up" size={16} /></button>
                <button className="icon ghost small" aria-label={`Move ${seat.name} down`} disabled={index === lobby.players.length - 1 || (index === 0 && !!lobby.players[1]?.bot)} onClick={() => send({ type: 'seat', playerId: seat.id, direction: 'down' })}><Icon name="down" size={16} /></button>
                {seat.id !== lobby.self && <button className="icon ghost small" aria-label={`Remove ${seat.name}`} onClick={() => { if (seat.bot || confirm(`Remove ${seat.name} from the room?`)) send({ type: 'remove', playerId: seat.id }); }}><Icon name="x" size={16} /></button>}
              </>}
            </div>;
          })}
        </div>
        {host && <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
          <span className="muted small grow">Add a bot to fill a seat:</span>
          <button className="small" disabled={full} onClick={() => send({ type: 'addBot', level: 'normal' })}>+ Normal bot</button>
          <button className="small" disabled={full} onClick={() => send({ type: 'addBot', level: 'hard' })}>+ Hard bot</button>
        </div>}
        {host && <p className="muted small" style={{ marginTop: 6 }}>Normal bots make the odd mistake; Hard bots rarely do.</p>}
        <p className="muted small" style={{ marginTop: 10 }}>Seating order is clockwise: it decides neighbours (moths, essence) and shopping order.</p>
        <div className="divider" style={{ margin: '14px 0' }} />
        <h3>Your board color</h3>
        <div className="swatches" role="group" aria-label="Board color" style={{ marginTop: 8 }}>
          {PLAYER_COLORS.map((color, index) => {
            const owner = lobby.players.find(seat => seat.color === index);
            return <button key={color.id} className="swatch" style={{ ['--c' as string]: color.hex }} aria-pressed={me.color === index}
              aria-label={`${color.name}${owner && owner.id !== lobby.self ? ` (taken by ${owner.name})` : ''}`}
              disabled={!!owner && owner.id !== lobby.self} onClick={() => send({ type: 'color', color: index })}>
              {owner && owner.id !== lobby.self && <span className="taken">✕</span>}
            </button>;
          })}
        </div>
      </section>

      <section className="panel">
        <div className="row"><h2 className="grow">Room settings</h2>{!host && <span className="muted small">Only the host can change these</span>}</div>
        <fieldset disabled={!host} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="settings-grid">
            <div className="setting">
              <h4>Ingredient books</h4>
              <p className="hint">Every color uses the book with this many bookmarks. Set 1 is the gentlest introduction. Pumpkins never change.</p>
              <div className="segmented" role="group" aria-label="Book set">
                {[1, 2, 3, 4, 5, 6].map(set => <button key={set} aria-pressed={settings.bookSet === set} onClick={() => update({ bookSet: set })}>{set}</button>)}
                <button aria-pressed={settings.bookSet === 'random'} onClick={() => update({ bookSet: 'random' })}>Random</button>
                <button aria-pressed={settings.bookSet === 'custom'} onClick={() => update({ bookSet: 'custom' })}>Custom</button>
              </div>
              {settings.bookSet === 'custom' && <div className="stack" style={{ gap: 6 }}>
                {BOOK_COLORS.map(color => <div className="book-row" key={color}>
                  <Token color={color} value={1} size={30} />
                  <span>{COLOR_NAMES[color]}</span>
                  <select aria-label={`${COLOR_NAMES[color]} book`} value={settings.books[color]} onChange={event => update({ books: { ...settings.books, [color]: Number(event.target.value) } })}>
                    {[1, 2, 3, 4, 5, 6].map(set => <option key={set} value={set}>Set {set}</option>)}
                  </select>
                </div>)}
                <div className="book-row">
                  <Token color="black" value={1} size={30} /><span>Moth</span>
                  <select aria-label="Moth book" value={settings.books.black} onChange={event => update({ books: { ...settings.books, black: Number(event.target.value) as 0 | 5 | 6 } })}>
                    <option value={0}>Base</option><option value={5}>Set 5</option><option value={6}>Set 6</option>
                  </select>
                </div>
              </div>}
            </div>

            <div className="setting">
              <h4>Locoweed</h4>
              <p className="hint">The wildcard ingredient from the expansions. It can be used on its own.</p>
              <select aria-label="Locoweed book" value={settings.locoChoice} onChange={event => update({ locoChoice: event.target.value as RoomSettings['locoChoice'] })}>
                <option value="none">Not in this game</option>
                <option value="random">Random book</option>
                {LOCO_BOOKS.map(book => <option key={book} value={book}>Book {book} — {BOOK_TEXT[`loco:${book}`].replace('Locoweed: ', '').slice(0, 52)}…</option>)}
              </select>
            </div>

            <div className="setting">
              <h4>Cauldron side</h4>
              <div className="segmented" role="group" aria-label="Cauldron side">
                <button aria-pressed={settings.cauldronSide === 'standard'} onClick={() => update({ cauldronSide: 'standard' })}>Book side</button>
                <button aria-pressed={settings.cauldronSide === 'tubes'} onClick={() => update({ cauldronSide: 'tubes' })}>Test tubes</button>
              </div>
              <p className="hint">{settings.cauldronSide === 'tubes'
                ? 'You get a second droplet on a row of test tubes. Whenever your droplet would move, choose which one moves and collect each tube\'s bonus.'
                : 'The standard cauldron.'}</p>
            </div>

            <div className="setting">
              <h4>Expansions</h4>
              <label className="switch"><input type="checkbox" checked={settings.witches} onChange={event => update({ witches: event.target.checked })} />
                <span>The Witches<span className="hint">Three witches (bronze, silver, gold). Each brewer may call each once; unused pennies score 2 VP.</span></span></label>
              <label className="switch"><input type="checkbox" checked={settings.overflow} onChange={event => update({ overflow: event.target.checked })} />
                <span>Overflow bowls<span className="hint">Keep drawing past the last space; bowl tokens score half their value.</span></span></label>
              <label className="switch"><input type="checkbox" checked={settings.alchemists} onChange={event => update({ alchemists: event.target.checked })} />
                <span>The Alchemists<span className="hint">Treat a patient and distill essence each round for extra bonuses.</span></span></label>
              <label className="switch"><input type="checkbox" checked={settings.expansionFortunes} onChange={event => update({ expansionFortunes: event.target.checked })} />
                <span>Expansion fortune cards<span className="hint">Adds the witch and alchemist cards when those expansions are on.</span></span></label>
            </div>

            <div className="setting">
              <h4>Table</h4>
              <label className="switch"><input type="checkbox" checked={settings.stats} onChange={event => update({ stats: event.target.checked })} />
                <span>Pull statistics<span className="hint">Show each brewer their explosion odds and bag contents while brewing.</span></span></label>
            </div>
          </div>
        </fieldset>
        <div className="divider" style={{ margin: '16px 0' }} />
        <h3>Books — {preview.label}</h3>
        {preview.books ? <div className="books-preview" style={{ marginTop: 10 }}>
          {(['orange', 'blue', 'red', 'yellow', 'green', 'purple', 'black'] as Color[]).map(color => {
            const book = color === 'orange' ? 'orange' : color === 'black'
              ? (preview.books!.black === 0 ? `black:0:${lobby.players.length === 2 ? 2 : 3}` : `black:${preview.books!.black}`)
              : `${color}:${preview.books![color as 'blue']}`;
            const costs = [1, 2, 4, 6].map(value => costOf(preview.books!, color, value)).filter(cost => cost !== null);
            return <div className="book-line" key={color}><Token color={color} value={1} size={32} /><p>{BOOK_TEXT[book]} <span className="muted">· {costs.join(' / ')} coins</span></p></div>;
          })}
        </div> : <p className="muted">{preview.label}</p>}
      </section>
    </div>

    <div className="stack">
      <section className="panel">
        <h2>Ready to brew?</h2>
        <p className="muted">{online} of {lobby.players.length} brewers connected. Quacks plays best with 2–4, and this table seats up to 8 (the ingredient supply grows with the table).</p>
        <div style={{ marginTop: 14 }}>
          {host ? <button className="pink big" style={{ width: '100%' }} disabled={online < 2} onClick={() => send({ type: 'start' })}>Start the game</button>
            : <p className="badge" style={{ fontSize: 14 }}>Waiting for the host to start…</p>}
          {host && online < 2 && <p className="muted small" style={{ marginTop: 8 }}>Share the invite link or add a bot — you need at least one more brewer.</p>}
        </div>
      </section>
      <ChatPanel lobby={lobby} send={send} />
    </div>
  </main>;
}
