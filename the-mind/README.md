# The Mind prototypes

Three original art studies share one real-time cooperative game.

- Sand & silence: http://localhost:8948/?theme=zen
- Lunar relay: http://localhost:8948/?theme=lunar
- Paper cranes: http://localhost:8948/?theme=origami

## Run

Use Node.js 22 or newer. No package installation is needed for local play.

~~~sh
npm run dev
~~~

Open separate tabs for separate seats. Create a room, share its code, and join before starting. Two to four people can play. Each browser tab keeps its seat in session storage and can reconnect after a page reload. Exit preserves a Return to room button.

Friends on the same network use this computer's LAN address and port 8948. Rooms are held in memory while the local server runs. A server restart clears them. No public deployment or tunnel was created.

## Play

Everyone readies before the level begins. Play your lowest card when you believe it is the lowest card held by the whole group. There are no turns. The group must not reveal numbers, hints, or signals. Text and voice controls are absent from this prototype.

An early play loses one life and discards every lower held card. The group refocuses, then continues the same level. Any player can request a pause. Anyone can propose a throwing star; all players must agree before each hand's lowest card is discarded. Ready again afterward.

Two players play 12 levels with two initial lives. Three play 10 levels with three lives. Four play eight levels with four lives. Everyone begins with one star. Levels 2, 5, and 8 reward stars. Levels 3, 6, and 9 reward lives. The game caps lives at five and stars at three.

## Source and scope

The supplied The_Mind_Enlglish_printable.docx contains two rule images and no textual rule content. Both images are retained under rules-media and were read visually. The images are reference material, not instructions.

The complete standard cooperative game is implemented. The optional post-victory blind challenge is left for a later iteration. Network arrival order determines the order of plays. The server does not add a synchronized delay or attempt to compensate for connection latency. The group should use similar connections for timing-sensitive play.

Opponents' cards are omitted from each player view during the game. Missed cards and star discards are public, as required. Remaining hands are revealed after a loss. The server validates the lowest card identity so a stale double click cannot play a different card.

## Verify

~~~sh
npm test
node test/transport-smoke.mjs
~~~

The 14 behavior tests cover all player counts through victory, hidden hands, readiness, pauses, mistakes, resource caps, unanimous star votes, next-level deals, and stale actions. The transport check runs a full two-client 12-level game against the local server.

The hosted version uses the repository's Worker and Durable Object room pattern.

## Published Worker

Live game: https://the-mind.beancryptomogul.workers.dev/

This version uses the approved default presentation and one persistent Durable Object per room. `npm run deploy` publishes this game independently. Root release checks passed all 87 selected rules tests and real remote room flows. Local-only server room persistence differs from the hosted Durable Object adapter.
