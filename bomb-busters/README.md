# Bomb Busters

A private co-op table for 2–5 bomb disposal experts, deployed as the `bomb-busters` Cloudflare
Worker (one SQLite Durable Object per room, static assets, no build step).

- `src/engine.js` — authoritative rules (pure functions, unit-tested)
- `src/missions.js` — **mission setups and equipment text: edit this from the real cards**
- `src/worker.js` — rooms, seats, WebSockets, chat and nudges (shared with the other tables)
- `public/` — the final UI (prototype D), original art, synthesised sound and music
- `prototypes/` — the design explorations; `d.html` is the approved design

```bash
npm test
npx wrangler deploy      # https://bomb-busters.beaneucalyptus2.workers.dev
```

## What is implemented

- Missions 1–8 (training), chosen by the host before each mission; the captain passes left
  between missions, and a win/loss record is kept per mission for the room.
- Stands: 2 experts use two stands each, 3 experts give the captain two, 4–5 one each. Wires are
  dealt evenly and sorted low to high. Every stand stays on one line and scrolls sideways (the mouse
  wheel scrolls sideways first while over a stand).
- Setup info tokens, dual cut, solo cut, reveal reds, yellow wires as one value, red/yellow markers
  on the tracker ("?" for "x out of y"), validation of completed values, the detonator dial (starts at
  the section for the number of experts), and the Double Detector character ability.
- Equipment: dealt one per expert from mission 4, unlocked once two wires of its number are cut,
  single use, played on your own turn.

## Provisional — check against the printed cards

- `MISSIONS` in `src/missions.js` is a reconstruction; the rulebook does not print the mission cards.
- `EQUIPMENT` names and effects are from memory. Card effects that let a teammate choose (for
  example which wire to reveal after a failed Double Detector) are resolved automatically.
- Equipment can only be used on your own turn.
- More character abilities can be added to `CHARACTERS` in `public/art.js`; the owner will supply
  photos of the remaining abilities, missions and cards.