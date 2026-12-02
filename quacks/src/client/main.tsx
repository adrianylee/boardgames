import { StrictMode, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/500.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './style.css';
import { createRoom, currentRoom, newCredential, recentRoom, roomPath, savedSeat, useRoom, validRoom } from './room.ts';
import type { Lobby } from './room.ts';
import { ArtDefs, Token } from './art/tokens.tsx';
import { Cauldron } from './art/Cauldron.tsx';
import { LobbyView } from './Lobby.tsx';
import { GameTable } from './Game.tsx';
import { RulesModal } from './Rules.tsx';
import { Icon, PrefsProvider, SettingsFields, SettingsModal, reducedMotion, usePrefs } from './ui.tsx';
import { play, unlockAudio, vibrate } from './sound.ts';
import type { Color } from '../game/data.ts';

function roomFrom(value: string) {
  const trimmed = value.trim().toLowerCase();
  if (validRoom.test(trimmed)) return trimmed;
  try { return roomPath.exec(new URL(trimmed).pathname)?.[1]?.toLowerCase() ?? ''; } catch { return ''; }
}

function Header({ status, roomId, onLeave }: { status?: 'connecting' | 'online' | 'offline'; roomId?: string; onLeave?: () => void }) {
  const { prefs, set } = usePrefs();
  const [settings, setSettings] = useState(false);
  const [rules, setRules] = useState(false);
  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  return <><header className="topbar">
    <a className="brand" href="/" aria-label="Quacks home"><img src="/favicon.svg" alt="" /><span>Quacks</span></a>
    {roomId && <span className="badge" title="Room code">{roomId.toUpperCase()}</span>}
    {status && <span className={`conn ${status === 'online' ? '' : 'off'}`} title={status === 'online' ? 'Connected' : 'Reconnecting'} aria-label={status === 'online' ? 'Connected' : 'Reconnecting'} />}
    <span className="spacer" />
    <button className="icon ghost" aria-label="How to play" onClick={() => setRules(true)}><Icon name="help" /></button>
    <button className="icon ghost hide-narrow" data-party-skip aria-label={prefs.sound ? 'Mute sounds' : 'Unmute sounds'} onClick={() => { set({ sound: !prefs.sound }); unlockAudio(); }}><Icon name={prefs.sound ? 'sound' : 'muted'} /></button>
    <button className="icon ghost hide-narrow" data-party-skip aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => set({ theme: dark ? 'light' : 'dark' })}><Icon name={dark ? 'sun' : 'moon'} /></button>
    <button className="icon ghost" aria-label="Settings" onClick={() => setSettings(true)}><Icon name="gear" /></button>
    {onLeave && <button className="icon ghost" aria-label="Leave room" onClick={onLeave}><Icon name="exit" /></button>}
  </header>
    <div hidden><SettingsFields party /></div>
    {settings && <SettingsModal onClose={() => setSettings(false)} />}
    {rules && <RulesModal onClose={() => setRules(false)} />}
  </>;
}

const DEMO_PLAYER = {
  id: 'demo', cauldron: [
    { token: { id: 1, color: 'orange' as Color, value: 1 }, pos: 1 }, { token: { id: 2, color: 'white' as Color, value: 2 }, pos: 3 },
    { token: { id: 3, color: 'green' as Color, value: 2 }, pos: 5 }, { token: { id: 4, color: 'purple' as Color, value: 1 }, pos: 6 },
    { token: { id: 5, color: 'yellow' as Color, value: 4 }, pos: 10 },
  ], overflow: [], droplet: 0, tube: 0, ratBonus: 0, start: 0, vp: 0, rubies: 1, flask: true, status: 'brewing' as const, stopped: false, exploded: false,
  protectedExplosion: false, bagCount: 4, held: [], laidOut: [], asideCount: 0, savedCount: 0, carryCount: 0, witchUsed: {}, essence: 0, patient: null,
  finalSpace: 11, lastFinal: 0, scoreChoice: null, money: 0, whiteTotal: 2, limit: 7, deciding: null, stats: { draws: 0, explosions: 0, bonusRolls: 0 },
};

function Home() {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { prefs } = usePrefs();
  const previous = recentRoom();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    unlockAudio();
    setError('');
    const form = new FormData(event.currentTarget);
    if (mode === 'join') {
      const id = roomFrom(String(form.get('invite')));
      if (id) location.assign(`/room/${id}`); else setError('Enter an invite link or a 4-letter room code.');
      return;
    }
    setBusy(true);
    try {
      const id = await createRoom(String(form.get('name')), String(form.get('password') ?? ''));
      location.assign(`/room/${id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create a room.');
      setBusy(false);
    }
  }

  return <>
    <Header />
    <main className="home">
      <section className="hero">
        <span className="badge pink">A private potion-brewing table · 2–8 players</span>
        <h1 style={{ marginTop: 12 }}>Quacks <span className="grad">All In</span></h1>
        <p className="lede">Pull ingredients from your bag, push your luck, and try not to blow up your cauldron. Play with friends on any device.</p>
        <div className="hero-chips" aria-hidden="true">
          {(['orange', 'white', 'green', 'blue', 'red', 'yellow', 'purple', 'black', 'loco'] as Color[]).map((color, i) => <Token key={color} color={color} value={[1, 2, 2, 4, 1, 2, 1, 1, 1][i]} size={52} />)}
        </div>
        <div className="feature-list">
          <div className="feature">🎲<span><b>Every rule, handled</b>All 6 book sets, witches, overflow bowls, the Alchemists and test tubes.</span></div>
          <div className="feature">📊<span><b>Optional odds</b>The host can switch on live explosion chances from your exact bag.</span></div>
          <div className="feature">🔔<span><b>Table tools</b>Chat, nudges and votes to keep the game moving.</span></div>
        </div>
      </section>
      <div className="stack">
        <div className="hero-art"><Cauldron player={DEMO_PLAYER} accent="#8a5cf0" reduced={reducedMotion(prefs)} live={false} /></div>
        <section className="panel entrance" aria-label="Play">
          <div className="segmented" role="group" aria-label="Create or join">
            <button aria-pressed={mode === 'create'} onClick={() => { setMode('create'); setError(''); }}>Create a room</button>
            <button aria-pressed={mode === 'join'} onClick={() => { setMode('join'); setError(''); }}>Join a room</button>
          </div>
          <form key={mode} onSubmit={submit}>
            {mode === 'create' ? <>
              <label>Your name<input autoComplete="nickname" name="name" maxLength={32} required placeholder="Wanda the Witch" /></label>
              <label>Room password <span className="muted small">Optional — friends will need it to join</span>
                <input name="password" type="password" maxLength={96} autoComplete="new-password" /></label>
            </> : <label>Invite link or room code<input name="invite" autoCapitalize="none" spellCheck={false} required placeholder="abcd" /></label>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="pink big" disabled={busy}>{busy ? 'Heating the cauldron…' : mode === 'create' ? 'Create room' : 'Join room'}</button>
          </form>
          {previous && validRoom.test(previous) && <a className="small" href={`/room/${previous}`}>Return to your last room ({previous.toUpperCase()})</a>}
        </section>
      </div>
    </main>
  </>;
}

interface Toast { id: number; text: string; kind?: 'nudge' | 'vote' | 'error' }

function useTableNotifications(lobby: Lobby | null, errorToast: { id: number; text: string } | null) {
  const { prefs } = usePrefs();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seenNudge = useRef<number | undefined>(undefined);
  const seenChat = useRef<number | undefined>(undefined);
  const seenCheer = useRef<number | undefined>(undefined);
  const push = (toast: Toast) => {
    setToasts(list => [...list.slice(-3), toast]);
    setTimeout(() => setToasts(list => list.filter(entry => entry.id !== toast.id)), 5200);
  };
  useEffect(() => { if (errorToast) { push({ ...errorToast, kind: 'error' }); play('click'); } }, [errorToast?.id]);
  useEffect(() => {
    if (!lobby) return;
    const names = new Map(lobby.players.map(seat => [seat.id, seat.name]));
    const nudges = lobby.controls?.nudges ?? [];
    const latest = nudges.at(-1)?.id ?? 0;
    if (seenNudge.current !== undefined) {
      for (const nudge of nudges.filter(entry => entry.id > seenNudge.current! && entry.target === lobby.self)) {
        push({ id: nudge.id + Math.random(), text: `${names.get(nudge.senderId) ?? 'Someone'} is ringing your bell!`, kind: 'nudge' });
        play('nudge');
        if (prefs.vibrate) vibrate([120, 60, 120]);
        if (!reducedMotion(prefs)) document.querySelector('main')?.animate([
          { transform: 'translateX(0)' }, { transform: 'translateX(-7px) rotate(-.3deg)' }, { transform: 'translateX(7px) rotate(.3deg)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' },
        ], { duration: 420 });
      }
    }
    seenNudge.current = Math.max(latest, seenNudge.current ?? 0);
    const chatCount = lobby.chat.length;
    if (seenChat.current !== undefined && chatCount > seenChat.current && lobby.chat.at(-1)?.playerId !== lobby.self) play('chat');
    seenChat.current = chatCount;
    const cheers = lobby.controls?.cheers ?? [];
    const lastCheer = cheers.at(-1)?.id ?? 0;
    if (seenCheer.current !== undefined && lastCheer > seenCheer.current) { play('win'); push({ id: Date.now(), text: `${names.get(cheers.at(-1)!.senderId)} cheers! 🎉` }); }
    seenCheer.current = lastCheer;
  }, [lobby]);
  return toasts;
}

function RoomView({ id }: { id: string }) {
  const [credentials, setCredentials] = useState(() => {
    const token = savedSeat(id);
    return token ? { token } as { token: string; name?: string; password?: string } : null;
  });
  const { lobby, status, error, send, toast } = useRoom(id, credentials);
  const toasts = useTableNotifications(lobby, toast);
  const leave = () => { if (confirm('Leave this room? You can come back with the invite link.')) location.assign('/'); };

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  let body: React.ReactNode;
  if (!lobby) {
    body = <main className="home" style={{ gridTemplateColumns: 'minmax(0, 520px)', justifyContent: 'center' }}>
      <section className="panel entrance">
        <h1>Join the table</h1>
        <p className="muted">Room <b>{id.toUpperCase()}</b></p>
        {credentials && !error ? <p role="status">{status === 'offline' ? 'Connection lost. Retrying…' : 'Stirring the cauldron…'}</p>
          : <form onSubmit={event => {
            event.preventDefault();
            unlockAudio();
            const form = new FormData(event.currentTarget);
            setCredentials({ name: String(form.get('name')), password: String(form.get('password') ?? ''), token: newCredential() });
          }}>
            <label>Your name<input autoComplete="nickname" name="name" maxLength={32} required /></label>
            <label>Room password <span className="muted small">If the host set one</span><input name="password" type="password" maxLength={96} autoComplete="current-password" /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="pink big">Join room</button>
          </form>}
        <a className="small" href="/">Back to the home page</a>
      </section>
    </main>;
  } else if (lobby.game) body = <GameTable lobby={lobby} send={send} />;
  else body = <LobbyView lobby={lobby} roomId={id} send={send} />;

  return <>
    <Header status={credentials ? status : undefined} roomId={id} onLeave={leave} />
    {body}
    <div className="toast-stack" aria-live="assertive">
      {toasts.map(entry => <div key={entry.id} className={`toast ${entry.kind ?? ''}`}>{entry.kind === 'nudge' && <Icon name="bell" className="ringing" />}{entry.text}</div>)}
    </div>
  </>;
}

function App() {
  const room = currentRoom();
  return <PrefsProvider>
    <ArtDefs />
    {room ? <RoomView id={room} /> : <Home />}
  </PrefsProvider>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
