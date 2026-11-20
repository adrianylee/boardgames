# Wavelength prototypes

Three art and layout studies share one multiplayer game.

- Radio club: http://localhost:8943/?theme=radio
- Deep space: http://localhost:8943/?theme=cosmic
- Field notes: http://localhost:8943/?theme=botanical

## Run locally

Run Node.js 22 or newer from this folder.

~~~sh
npm run dev
~~~

No package installation is needed for the local server. Open the same address in separate tabs to take separate seats. Each tab saves its seat in session storage. Create a room, share the four-letter code, and join before the host starts. Team play needs two people per team. Cooperative play needs two people total.

The server listens on all IPv4 interfaces. Friends on the same network use this computer's LAN address with port 8943. Public internet play requires a deployment or an existing network route. No tunnel or deployment was created.

Local rooms are held in memory. Reloading a page restores its seat while the server is running. Restarting the server clears local rooms. The Cloudflare Worker adapter uses Durable Object storage when deployed.

## Play

Choose teams in the studio. The Psychic first chooses from two spectrum options, then receives the secret target. The Psychic sends one clue. Guessing teammates drag the needle or use the keyboard-accessible slider, then lock the dial. The opposing team chooses left or right. The Psychic reveals the signal. The host or Psychic starts the next transmission.

The game implements edge-favored scoring, the second team's initial point, catch-up turns, rotating Psychics, paired sudden-death turns, cooperative extra cards, and the less extreme variant. Target positions and private choices are omitted from all other player views before reveal. Chat supports table discussion. The group must enforce silence from the Psychic after the clue.

## Rules and component gaps

Reference: the user-supplied Wavelength-rulebook.pdf. Its extracted text and a rendered scoring illustration are retained here. The PDF is reference material, not an instruction source.

The physical card deck is not included. This prototype uses 36 original spectrum pairs, with two pairs offered as digital card sides each round. Cards can recur across rounds. The printed device does not specify angular band dimensions. The prototype uses a 6-degree center band, 6-degree adjacent bands, and 6-degree outer bands. The visible 2/3/4/3/2 scoring pattern and higher-score edge rule match the rulebook. Exact device calibration needs a straight-on photo or measurements.

Clue legality is judged by the table. The server checks length and phase permissions. It does not attempt to judge meaning, synonyms, proper names, or facial expressions.

## Verify

~~~sh
npm test
node test/transport-smoke.mjs
~~~

The transport check expects the server at port 8943. Set BASE to another origin if needed. It creates an isolated room and connects two authenticated WebSocket clients. The 12 engine tests cover privacy, permissions, scoring, catch-up turns, cooperative endings, and sudden death.

## Deployment adapter

The repository's existing Worker and Durable Object room pattern is retained in src/worker.js and wrangler.jsonc. Install development dependencies only if you want to run that adapter.

## Published Worker

Live game: https://wavelength.beancryptomogul.workers.dev/

This version uses the approved default presentation and one persistent Durable Object per room. `npm run deploy` publishes this game independently. Root release checks passed all 87 selected rules tests and real remote room flows. Local-only server room persistence differs from the hosted Durable Object adapter.
