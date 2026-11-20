# Wits & Wagers: the "Congratulate" effect

Source: `~/boardgames/board-games/wits-and-wagers` (monorepo, HEAD `9ea905b`). The working tree matched HEAD for `src/`, `e2e/` and `public/` when this was written (`git diff --stat HEAD` was empty), so the code below is the committed code. Line numbers are from HEAD.

The full history lives in the old standalone repo `~/boardgames/wits_and_wagers`, which the monorepo imported in one commit. The prompts that asked for the effect were found in local Codex session logs. They are quoted verbatim in section 3.

---

## 1. What the player sees

**Trigger.** The game ends (`phase === 'finished'`). The reveal panel shows a large "X wins!" headline and a **Congratulate** button under it (`src/client/app.mjs:226-237`). Any player can press it, as often as they like.

1. **Press.** The button squashes and springs back over 180 ms (`buttonFeedback`, `src/client/feedback.mjs:64-72`). A short synth click plays (`src/client/app.mjs:901-905`).
2. **Server.** The client sends `{ type: 'congratulate', round }` (`src/client/app.mjs:884-886`). The room appends a reaction event (`src/game/room.mjs:320-336`). Presses from one sender less than 150 ms apart are rejected. The counter is shared by the whole table: if *anyone* pressed in the last 2 s, `count` goes up by one, otherwise it resets to 1. Each event carries `clip: (revision + 1) % 2`, so successive presses alternate between the two sounds.
3. **Every client** that sees a new reaction id runs `handleReactions` (`src/client/app.mjs:378-408`). This is the same on all screens, so everyone sees the celebration, not only the person who pressed:
   - **Sound.** One of two confetti pops at volume 0.2, alternating per press: `confetti-pop.mp3` when `clip` is 1, `confetti-pop-sound-effect.mp3` when it is 0 (`public/`, copied from Machi Koro 2).
   - **Confetti (0 to ~4 s).** 48 small 6x9 px flakes in four party colours fall from the top of the screen, swaying side to side like leaves and spinning. Every 4th flake is a "leaver": it starts near a side edge (10% or 90% of the width), drifts sideways about 26% of the screen width, and fades out about 77% of the way down after 1.75 to 2.2 s. The rest start at random x and fall the full height in 2.9 to 3.9 s. Start times are staggered by up to 252 ms.
   - **Streamers (0 to 4 s, only with the `confetti-pop-sound-effect` clip, so every other press).** 14 coloured ribbons shoot up from the left and right edges, low on the screen. They arc up, slow down, wave, and fall under gravity. Each ribbon is a curling trail about 0.36 s long, drawn on a canvas. Everything fades out over the last 0.5 s.
   - **Counter badge.** A red `×N` bubble sits on the top-right corner of the button. It stays fully visible for 1.5 s and fades out by 2 s (`nudge-fade`). A newer press restarts it.
4. **Cleanup.** The layer removes itself after 4.25 s. With `prefers-reduced-motion: reduce`, neither confetti nor streamers render, but the sound still plays.

The e2e test that pins this behaviour is at `e2e/table.spec.mjs:146-150`: one press gives 48 `.confetti-full i`, a second player's press makes the badge read `×2`, and that second press shows one streamer `canvas`.

---

## 2. The complete code, verbatim

### 2a. Visual effect: `src/client/feedback.mjs:61` and `:78-167`

```js
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const partyColors = ['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff'];

function launchRibbons(layer, width, height, burst) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ink = canvas.getContext('2d');
  if (!ink) return;
  ink.scale(scale, scale);
  ink.lineCap = 'round';
  ink.lineJoin = 'round';
  layer.append(canvas);
  const ribbons = Array.from({ length: 14 }, (_, i) => {
    const left = (i + burst) % 2 === 0;
    const x = left ? -8 : width + 8;
    const y = height * (.48 + Math.random() * .3);
    return {
      x, y, vx: (left ? 1 : -1) * Math.min(width, 950) * (.36 + Math.random() * .45),
      vy: -height * (.46 + Math.random() * .47), phase: Math.random() * Math.PI * 2,
      thickness: 2 + Math.random() * 3, points: [],
    };
  });
  const start = performance.now();
  let previous = start;
  function frame(now) {
    const age = (now - start) / 1000;
    if (!layer.isConnected || age >= 4) return;
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    ink.clearRect(0, 0, width, height);
    ink.globalAlpha = Math.min(1, (4 - age) * 2);
    ribbons.forEach((ribbon, i) => {
      const time = age - i * .026;
      if (time < 0) return;
      ribbon.vx += (Math.sin(time * 7 + ribbon.phase) * 235 - ribbon.vx * .7) * dt;
      ribbon.vy += (height * .64 - ribbon.vy * .36) * dt;
      ribbon.x += ribbon.vx * dt;
      ribbon.y += ribbon.vy * dt;
      ribbon.points.unshift({ x: ribbon.x, y: ribbon.y, time: age });
      while (ribbon.points.at(-1)?.time < age - .36) ribbon.points.pop();
      ink.strokeStyle = partyColors[i % partyColors.length];
      ink.lineWidth = ribbon.thickness;
      ink.beginPath();
      ribbon.points.forEach((point, j) => {
        const curl = Math.sin(time * 9 - j * .5 + ribbon.phase) * Math.min(j * 1.3, 13);
        if (j === 0) ink.moveTo(point.x, point.y);
        else ink.lineTo(point.x + curl, point.y + curl * .4);
      });
      ink.stroke();
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export function confetti(burst, withRibbons = false) {
  if (reduced()) return;
  const layer = document.createElement('div');
  layer.className = 'confetti-full';
  layer.setAttribute('aria-hidden', 'true');
  const width = innerWidth;
  const height = innerHeight;
  document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement('i');
    const leavesEarly = i % 4 === 0;
    const direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? .1 : .9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * .26 : (Math.random() - .5) * width * .14;
    const sway = 16 + Math.random() * 27;
    const phase = Math.random() * Math.PI * 2;
    const spin = (Math.random() - .5) * 980;
    flake.style.background = partyColors[(i + burst) % partyColors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, frame) => {
      const progress = frame / 20;
      const x = origin + drift * progress + sway * Math.sin(progress * Math.PI * 7 + phase);
      const y = height * (leavesEarly ? .77 : 1.07) * progress;
      return { transform: `translate(${x}px,${y}px) rotate(${progress * spin}deg)`, opacity: progress === 1 ? 0 : 1 };
    });
    flake.animate(frames, {
      duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000,
      delay: i % 13 * 21,
      fill: 'both',
    }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (withRibbons) launchRibbons(layer, width, height, burst);
  setTimeout(() => layer.remove(), 4250);
}
```

`burst` is the reaction id. It only rotates which colour each flake gets and which side each ribbon launches from, so consecutive presses look different.

### 2b. Button press bounce: `src/client/feedback.mjs:63-72`

```js
const pressAnimations = new WeakMap();
export function buttonFeedback(control) {
  if (reduced()) return;
  const nudge = control.classList.contains('roster-nudge');
  pressAnimations.get(control)?.cancel();
  pressAnimations.set(control, control.animate([
    { transform: 'scale(1)' }, { transform: nudge ? 'scale(.9)' : 'scale(.96)', offset: .25 },
    { transform: nudge ? 'scale(1.07)' : 'scale(1.015)', offset: .62 }, { transform: 'scale(1)' },
  ], { duration: nudge ? 260 : 180, easing: 'ease-out' }));
}
```

It is wired to every trusted button click (`src/client/app.mjs:901-905`):

```js
document.addEventListener('click', (event) => {
  const button = event.target.closest?.('button, summary');
  if (!event.isTrusted || !button || button.matches(':disabled')) return;
  buttonFeedback(button);
  if (!button.matches('#guess-form button, [data-action="sound"]')) sound('click', muted);
```

### 2c. Audio: `src/client/feedback.mjs:1-36` and `src/client/motion.mjs:5-14`

```js
let context;
let clock;
const clips = new Map();
const urls = ['round-fanfare', 'round-sad', 'ticking-clock', 'confetti-pop-sound-effect', 'confetti-pop'];

export function prepareFeedback(audio) {
  if (!audio) return;
  context = audio;
  for (const name of urls) void buffer(name).catch(() => {});
}

function buffer(name) {
  if (!clips.has(name)) {
    clips.set(name, fetch('/' + name + '.mp3').then(async (response) => {
      if (!response.ok) throw new Error('Sound unavailable');
      return context.decodeAudioData(await response.arrayBuffer());
    }).catch((error) => {
      clips.delete(name);
      throw error;
    }));
  }
  return clips.get(name);
}

export function playClip(name, volume, isMuted) {
  if (isMuted() || context?.state !== 'running') return;
  void buffer(name).then((clip) => {
    if (isMuted() || context.state !== 'running') return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = clip;
    gain.gain.value = volume;
    source.connect(gain).connect(context.destination);
    source.start();
  }).catch(() => {});
}
```

```js
// motion.mjs: called on the first user gesture to unlock Web Audio
let context;
export function unlockAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    context ??= new Audio();
    prepareFeedback(context);
    if (context.state === 'suspended') void context.resume().catch(() => {});
  } catch { /* Sound is optional. */ }
}
```

Sound files: `public/confetti-pop.mp3` (68,316 bytes) and `public/confetti-pop-sound-effect.mp3` (28,416 bytes). Copy both. They are served from the site root (`/confetti-pop.mp3`).

### 2d. HTML hook: `src/client/app.mjs:226-237`

```js
  const winners = s.phase === 'finished' ? `<p class="victory">${winningNames.length ?
    esc(winningNames.join(' & ')) + (winningNames.length === 1 ? ' wins!' : ' tie for the win!') : 'Game complete'}</p>` : '';
  ...
    ${winners}${s.phase === 'finished' ? '<button class="congratulate" data-action="congratulate">Congratulate</button>' : ''}</section>`;
```

Click dispatch (`src/client/app.mjs:884-886`):

```js
    case 'nudge': case 'congratulate':
      await act({ type: action, round: state.round });
      break;
```

### 2e. Client reaction handler: `src/client/app.mjs:44-45` and `:378-408`

`handleReactions(next)` runs on every state update (`app.mjs:346`). `reactionCursor` is reset to `null` on room join (`app.mjs:97`), so old reactions never replay when someone loads the page.

```js
let reactionCursor = null;
let counterTimer;

function handleReactions(s) {
  const entries = s.reactions ?? [];
  const fresh = reactionCursor === null ? [] : entries.filter((event) => event.id > reactionCursor);
  reactionCursor = Math.max(reactionCursor ?? 0, ...entries.map((event) => event.id));
  for (const event of fresh) {
    if (event.type === 'congratulate') {
      const clip = event.clip ? 'confetti-pop' : 'confetti-pop-sound-effect';
      confetti(event.id, clip === 'confetti-pop-sound-effect');
      playClip(clip, .2, () => muted);
    } else if (event.senderId !== s.me) {
      message(event.name + ' nudged you');
      shake(main);
      sound('nudge', muted);
    }
  }
  const latest = entries.findLast((event) => event.type === 'congratulate' || event.senderId === s.me);
  const button = latest && main.querySelector('[data-action="' + latest.type + '"]');
  if (!button || button.dataset.counter === String(latest.id)) return;
  const age = Math.max(0, s.serverNow - latest.at);
  if (age >= 2000) return;
  button.dataset.counter = latest.id;
  button.querySelector('.nudge-counter')?.remove();
  const counter = document.createElement('span');
  counter.className = 'nudge-counter';
  counter.setAttribute('aria-hidden', 'true');
  counter.textContent = '×' + latest.count;
  counter.style.animationDelay = '-' + age + 'ms';
  button.append(counter);
  clearTimeout(counterTimer);
  counterTimer = setTimeout(() => counter.remove(), 2000 - age);
}
```

The negative `animationDelay` keeps the badge's fade in sync with server time, so a late client doesn't show a fresh badge.

### 2f. Server side: `src/game/room.mjs:320-336` and `:380-381`

```js
  } else if (action.type === 'nudge' || action.type === 'congratulate') {
    const nudge = action.type === 'nudge';
    requireGame(room.phase === (nudge ? 'reveal' : 'finished') && action.round === room.round,
      'This action is unavailable right now.', 409);
    const targets = nudge ? participants(room).filter((p) => p.id !== player.id && !room.ready[p.id] && (!online || online.has(p.id)))
      .map((p) => p.id) : [];
    requireGame(!nudge || targets.length, 'Everyone else is ready.');
    room.reactions ??= [];
    const previous = room.reactions.findLast((event) => event.senderId === player.id && event.type === action.type && event.round === room.round);
    requireGame(!previous || now - previous.at >= 150, 'Give it a moment.', 429);
    const priorPress = nudge ? previous : room.reactions.findLast((event) => event.type === 'congratulate' && event.round === room.round);
    const count = priorPress && now - priorPress.at < 2000 ? priorPress.count + 1 : 1;
    room.reactions = [...room.reactions.filter((event) => now - event.at < 4500).slice(-39), {
      id: room.revision + 1, type: action.type, round: room.round, senderId: player.id, name: player.name, targets, at: now,
      count, clip: (room.revision + 1) % 2,
    }];
```

Projection to each player (`roomView`):

```js
    reactions: (room.reactions ?? []).filter((event) => event.round === room.round && now - event.at < 4500 &&
      (event.type === 'nudge' ? room.phase === 'reveal' && (event.senderId === player.id || event.targets.includes(player.id)) : room.phase === 'finished')),
```

Constants: 150 ms per-sender rate limit, 2000 ms shared streak window, 4500 ms event lifetime, at most 40 events kept.

### 2g. CSS: `src/client/refinements.css:171-184`

```css
.victory { font-family:'DM Serif Text',Georgia,serif; font-size:clamp(2.6rem,6vw,5rem); line-height:1; flex-basis:100%; overflow-wrap:anywhere; }
.roster-nudge,.congratulate { position:relative; }
.nudge-counter { position:absolute; right:-8px; top:-9px; z-index:5; min-width:23px; height:23px; display:grid; place-items:center;
  padding:0 3px; border-radius:999px; background:#d84130; color:#fff; font-size:.75rem; pointer-events:none; animation:nudge-fade 2s both; }
@keyframes nudge-fade { 0%,75% { opacity:1; } 100% { opacity:0; visibility:hidden; } }
.confetti-full { position:fixed; inset:0; overflow:hidden; pointer-events:none; z-index:30; }
.confetti-full i { position:absolute; top:-14px; left:0; width:6px; height:9px; }
.confetti-full canvas { position:absolute; inset:0; width:100%; height:100%; }
```

The button itself has no dedicated style. It takes the game's generic `button` style. Confetti motion is all Web Animations API, with no CSS keyframes (the original keyframe version was removed in `bba9344`, see below).

---

## 3. History

All three commits are in the standalone repo `~/boardgames/wits_and_wagers`. The monorepo has only the import commit. `git log -S` for `confetti`, `congratulate` and `launchRibbons` finds nothing after `795bf30`, so the effect has not changed since the import.

| Commit | Date | Message (verbatim, full body) | What changed |
|---|---|---|---|
| `673b2eb` | 2026-11-12 15:12 -0800 | `Refine the table and add round feedback` | Added the Congratulate button, server reactions, `confetti(burst)`, the two MP3s and the `×N` badge. Confetti v1 used one CSS keyframe and fell straight down. The counter was per sender. |
| `351f86b` | 2026-11-12 21:01 -0800 | `Refine the table and configure question mixes` | Made the counter shared: `priorPress` now looks at anyone's last congratulate, not only the sender's. |
| `bba9344` | 2026-11-13 12:50 -0800 | `Improve wager chips, stacked plaques, and celebrations` | Replaced the keyframe with per-flake leaf-sway WAAPI paths and early leavers, and added `launchRibbons` tied to the `confetti-pop-sound-effect` clip. |
| `795bf30` (monorepo) | 2026-11-14 00:16 -0800 | `Import five board games into a monorepo` / `Beananza, Decrypto, Machi Koro 2, Quacks and Wits & Wagers, each copied` / `from its standalone repository into its own folder.` | Copied it unchanged. |

None of the commit messages has more than a subject line, except the import.

**v1 confetti (673b2eb), for reference:**

```js
export function confetti(burst) {
  if (reduced()) return;
  const layer = document.createElement('div');
  layer.className = 'confetti-full';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement('i');
    const delay = (i % 13) * .025;
    flake.style.left = ((i * 61 + burst * 17) % 100) + '%';
    flake.style.background = ['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff'][(i + burst) % 4];
    flake.style.animationDelay = delay + 's';
    flake.style.animationDuration = (4 - delay) + 's';
    layer.append(flake);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 4000);
}
```
```css
.confetti-full i { position:absolute; top:-12px; width:6px; height:9px; opacity:0; animation:confetti-drop ease-out; }
@keyframes confetti-drop { 0% { transform:translateY(-12px); opacity:1; } 85% { opacity:1; } 100% { transform:translate(15px,105vh) rotate(670deg); opacity:0; } }
```

### The prompts (verbatim user text, from Codex session logs)

No prompt text is in either repo (no README, docs or prototype mentions it). These three were found in a local Codex session log from 2026-11-12. Each was a browser comment pinned to the live site.

**Prompt 1, 2026-11-12 23:00 UTC (became `673b2eb`), Comment 12 on the win message:**

> Make the win message a lot larger (3-4x) and add a congratulations button (the exact same as machi koro) that spams confetti and has a sound effect exaclty the same way as the machi koro one is implemented.

The agent's notes in the follow-up session say it took "Machi Koro 2 confetti sounds" for the clips.

**Prompt 2, 2026-11-13 04:17 UTC (became `351f86b`), Comment 6:**

> the congratulate button counter should be shared across all players. All players can contribute towards it. Counter doesn't reset until no one in the entire lobby has pressed it for a set period of time (2 seconds). The animation can stay the same.

**Prompt 3, 2026-11-13 20:43 UTC (became `bba9344`), Comment 1 pinned to `button.congratulate`:**

> make the confetti not fall in a straight line. it needs to wave back and forth (horizontal movement) like a falling leaf. Allow some confetti to move off screen halfway through. When the streamer sound pops, literally add streamers to show up as well. The streamers should pop up from the right of left side and use physics to move down the screen. The models themselves can be simple and single color but they shouldn't fall down in a straight line (randomized movement), ribbon physics.

The press counter comes from a separate nudge prompt in the same 23:00 message: "the same individual critical counter as machi koro 2 implementation".

---

## 4. Portable version

### 4a. Self-contained snippet

This is the same physics and timing with no game state, no server and no build step. `celebrate()` returns nothing and cleans up after itself. For multiplayer, call it on every client when the "congratulate" event arrives, and pass the event id as `seed`.

```css
.celebrate-layer { position:fixed; inset:0; overflow:hidden; pointer-events:none; z-index:9999; }
.celebrate-layer i { position:absolute; top:-14px; left:0; width:6px; height:9px; }
.celebrate-layer canvas { position:absolute; inset:0; width:100%; height:100%; }
/* optional press counter badge: put it on a button with position:relative */
.celebrate-count { position:absolute; right:-8px; top:-9px; min-width:23px; height:23px; display:grid; place-items:center;
  padding:0 3px; border-radius:999px; background:#d84130; color:#fff; font-size:.75rem; pointer-events:none; animation:celebrate-fade 2s both; }
@keyframes celebrate-fade { 0%,75% { opacity:1; } 100% { opacity:0; visibility:hidden; } }
```

```js
/**
 * Full-screen confetti (48 leaf-swaying flakes) plus optional streamer ribbons.
 * seed: any integer; rotates colours and ribbon sides so repeat presses differ.
 * ribbons: draw the 14 canvas streamers (Wits shows them on every other press).
 * sound: optional URL of a pop clip, played at 0.2 volume.
 */
export function celebrate({ seed = 0, ribbons = true, sound, colors = ['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff'] } = {}) {
  if (sound) { const a = new Audio(sound); a.volume = .2; a.play().catch(() => {}); }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const width = innerWidth, height = innerHeight;
  const layer = document.createElement('div');
  layer.className = 'celebrate-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement('i');
    const leavesEarly = i % 4 === 0;
    const direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? .1 : .9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * .26 : (Math.random() - .5) * width * .14;
    const sway = 16 + Math.random() * 27;
    const phase = Math.random() * Math.PI * 2;
    const spin = (Math.random() - .5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20;
      const x = origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase);
      const y = height * (leavesEarly ? .77 : 1.07) * p;
      return { transform: `translate(${x}px,${y}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, {
      duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000,
      delay: i % 13 * 21, fill: 'both',
    }).finished.then(() => flake.remove(), () => flake.remove());
  }

  if (ribbons) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ink = canvas.getContext('2d');
    if (ink) {
      ink.scale(scale, scale);
      ink.lineCap = 'round';
      ink.lineJoin = 'round';
      layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => {
        const left = (i + seed) % 2 === 0;
        return {
          x: left ? -8 : width + 8, y: height * (.48 + Math.random() * .3),
          vx: (left ? 1 : -1) * Math.min(width, 950) * (.36 + Math.random() * .45),
          vy: -height * (.46 + Math.random() * .47), phase: Math.random() * Math.PI * 2,
          thickness: 2 + Math.random() * 3, points: [],
        };
      });
      const start = performance.now();
      let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000;
        if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, .05);
        previous = now;
        ink.clearRect(0, 0, width, height);
        ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * .026;
          if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * .7) * dt; // wave + air drag
          r.vy += (height * .64 - r.vy * .36) * dt;                       // gravity + drag
          r.x += r.vx * dt;
          r.y += r.vy * dt;
          r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - .36) r.points.pop();     // 0.36 s trail
          ink.strokeStyle = colors[i % colors.length];
          ink.lineWidth = r.thickness;
          ink.beginPath();
          r.points.forEach((pt, j) => {
            const curl = Math.sin(time * 9 - j * .5 + r.phase) * Math.min(j * 1.3, 13);
            if (j === 0) ink.moveTo(pt.x, pt.y);
            else ink.lineTo(pt.x + curl, pt.y + curl * .4);
          });
          ink.stroke();
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}
```

Usage that matches Wits (alternate clip, streamers with the second clip, `×N` badge):

```js
let presses = 0, lastPress = 0;
button.addEventListener('click', () => {
  const now = Date.now();
  presses = now - lastPress < 2000 ? presses + 1 : 1;
  lastPress = now;
  const streamerClip = presses % 2 === 0;
  celebrate({ seed: presses, ribbons: streamerClip, sound: streamerClip ? '/confetti-pop-sound-effect.mp3' : '/confetti-pop.mp3' });
  button.querySelector('.celebrate-count')?.remove();
  const badge = Object.assign(document.createElement('span'), { className: 'celebrate-count', textContent: '×' + presses });
  button.append(badge);
  setTimeout(() => badge.remove(), 2000);
});
```

Two differences from the original, both deliberate. Sound uses `new Audio()` rather than a shared, pre-decoded Web Audio buffer, so it needs no unlock step. The original also plays sound under reduced motion, and this keeps that. In a real multiplayer game, keep the streak count and clip choice on the server, as `room.mjs` does, so every screen agrees.

### 4b. Prompt to recreate it

> Add a **Congratulate** button under the winner headline on the game-over screen. Any player can press it, any number of times, and every connected player sees and hears the result.
>
> On each press, play a confetti-pop sound at 20% volume. Alternate between two pop clips on successive presses. Drop 48 small 6x9 px confetti flakes in four colours (#ffcb62, #f282ad, #70d6a0, #68b3ff) over the whole screen. Use a fixed, click-through layer, and animate with the Web Animations API, not CSS keyframes. Each flake follows a 21-keyframe path: it sways side to side like a falling leaf (sine, 3.5 cycles, 16-43 px amplitude) and spins up to ±490°. Most flakes start at a random x and fall the full height in 2.9-3.9 s. Every 4th flake starts near a side edge and drifts sideways about a quarter of the screen. It fades out three quarters of the way down after about 2 s. Stagger start times by up to about 250 ms.
>
> On the presses that use the second ("streamer") clip, also launch 14 canvas ribbons from alternating left and right edges, low on the screen. Fire them upward and inward, with a sine wave on horizontal velocity, air drag, and gravity. Draw each ribbon as a 0.36 s curling trail of 2-5 px lines. Fade all of it out over the last 0.5 s of a 4 s run, then remove the layer.
>
> Show a red `×N` badge on the button's top-right corner. Share the count across the whole table: it goes up while anyone presses within 2 s of the last press, and resets to 1 after 2 s of quiet. The badge stays visible 1.5 s and fades by 2 s. Rate-limit each player to one press per 150 ms. Give the button a quick squash-and-spring on press (scale .96 then 1.015, 180 ms). With `prefers-reduced-motion`, skip the visuals and keep the sound. Never replay old celebrations when someone joins or reloads.
