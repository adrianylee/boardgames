# How the Board Games site works

This explains the lobby platform on the `party-platform-slice` branch: what players see, how the pieces connect, and how each game is handled. It is written for the site owner and for whoever works on the code next. Nothing here is deployed yet.

## In one paragraph

Everyone visits one address, the hub. The hub shows the shelf of 55 games, handles accounts and keeps the lobbies. A signed-in host opens a lobby, friends join with a link (no account needed), and the host picks a game card. When the host starts it, every player's screen switches to that game, played inside the hub page. The game still runs on its own Cloudflare Worker with its own look, rules and sound. When a game ends, the game's Worker tells the hub who won, and the hub updates that game's leaderboard. The host can then bring everyone back to the same lobby and pick another game.

## The pieces

| Piece | Where | What it does |
| --- | --- | --- |
| Hub Worker (`boardgames`) | `hub/` | Serves the shelf page, accounts, lobbies and leaderboards. |
| Accounts and stats database (D1) | `hub/migrations/` | Users, sign-in sessions, matches, results. |
| Lobby (`Party` Durable Object) | `hub/src/party.js` | One per lobby code. Members, host, chosen game, the running match, the leave vote. |
| Game Workers | one folder per game | Unchanged games, plus a small lobby entrance and a `result()` function. |
| The contract | `shared/party/` | Ticket signing, the embed script, the enroll script. Shared by every game. |

```mermaid
flowchart LR
  B[Player's browser on the hub page] -- page, sign-in, lobby socket --> H[Hub Worker]
  H --- D[(D1: users, sessions, matches, results)]
  H --- P[Party Durable Object per lobby]
  B -- iframe with a signed ticket --> G[Game Worker]
  G -- signed result, internal link --> H
```

## What players see

**The header.** Left to right: the Extras dice (it reads **Hub** on the Extras page, as the way back), search, the player-count filter, then on the right a **Stats** link (it turns into **Return** on the Stats page, back to wherever the player was; the lobby on the right stays connected the whole time), a **Friends** link that works the same way (it reads **Return** on the Friends page), the light/dark switch, and the player's **display name** (opens Settings) or a **Sign in** button.

**Anyone (no account).** Sees the shelf exactly as before. Clicking a card opens that game's page. To play, they open an invite link (`/?party=ABCD`) or type the four-letter code, then type the name they want for that lobby. That's all a guest ever does. Rankings and the Stats page ask them to sign in.

**Signed-in player.** Can host lobbies, sees every game's leaderboard, and has a **Stats page** (games played, competitive win rate, and a line per game) and **Settings** (display name and password).

**Host.** Presses "Start a lobby" (right column), copies the invite link, waits for friends to appear in the member list, and clicks a card on the left to pick the game. Anyone else in the lobby who opens a game's page suggests it: "suggests <game>" appears under their name in the member list, and the host can click it to pick that game. Picking a game clears everyone's suggestion of it. The lobby panel then shows the game and either "Start <game>" or "Set up <game>" (see below). The host can remove people from the lobby.

**Inside a game.** The shelf disappears and the game fills the page under one standard banner, coloured in the game's own theme colour (its `theme` in `hub/public/games.json`, taken from the game's `<meta name="theme-color">` by `node hub/scripts/theme-colors.mjs`, with light or dark text chosen for contrast). Back in the lobby the banner is gone and the hub's own colours return. Everything below the banner is the game exactly as it looks on its own site.

**The banner, left to right.** The hub logo, the game's name and lobby code, the game's status chips (round, score), who is playing, then **Hub** (with the leave vote or **Play again** beside it when there is one), and three standard buttons at the right end, the same for every game:

1. **Copy lobby code.** A copy icon and the code. One click copies the invite link, and the button reads "Copied" for a moment.
2. **Rules (?).** Presses the game's own rules or how-to-play button, which the embed script mirrors from the game's hidden top bar. A game with no such button shows the ? greyed out, with a tooltip saying so.
3. **Settings (gear, always rightmost).** One flat menu. The hub draws every game's own settings in it: an on/off setting is a switch, a volume is a slider, a pick among a few options is a row of buttons or a dropdown. No game's own Settings button or dialog appears here. The headings:
   - **Sound**, **Music** and **Theme** hold the game's settings for those (`groupItems` in `hub/public/helpers.js`). Theme also has the hub's own Light and Dark.
   - **Display** has Fullscreen.
   - **Alerts** has the game-alerts switch.
   - **Game** holds the game's other settings (animation speed, graphics, hints) and any other button from its top bar.
   - **Back to lobby** is the last row, under a line. See "Returning to the lobby".

   A change made here is made in the game the way a player would make it, so the game saves it and it is still set after a reload. Esc or a click outside closes the menu, and focus returns to the gear. A game marks its settings with `data-party-setting` (see `shared/party/README.md`); a game that marks nothing has its top-bar buttons mirrored by label.

**Hub only.** A game's own address, opened directly, sends the player to that game's page on the hub. Games still open directly on `localhost` for development.

**Fullscreen.** The switch in Settings hides the browser's bars and the banner, so the table fills the screen. Esc brings both back. A faint button in the top right corner still opens Settings, where the switch turns it off.

**Stepping out to the hub.** **Hub** (or the logo) shows the shelf, the lobby and the stats pages while the game keeps running behind them. **Return to the game** in the lobby column brings the table back as it was. The first time, a note says the table keeps going while you're away, which matters in real-time games. A new game or a rematch brings everyone back to the table.

## Accounts, usernames and passwords

- **Sign in** and **Create account** are two tabs of one window. "Don't have an account? Create one" switches tabs.
- **Login username and display name.** The login username is chosen at sign-up and never changes; it is only for signing in and for Forgot password. The display name is what everyone sees in lobbies, rankings and stats. It starts equal to the login username and can be changed in Settings. Both are 3 to 20 characters (letters, numbers, spaces, dots, dashes, underscores), and no display name can match anyone else's display name or login username, ignoring capitals.
- **Passwords** can be any length (at least one character). The window suggests something easy to remember that isn't reused from another site. Passwords are never stored: the hub keeps a PBKDF2-SHA256 hash (100,000 rounds, a random salt per account).
- **Forgot password?** asks for the username, the answer to "What is the Discord username of this site's creator?" (Twimposter, ignoring capitals and spaces) and a new password. A right answer sets the new password at once, signs that account out everywhere else and signs the player in. This is an honor system: anyone who knows the answer can reset any account, which suits private rooms among friends. The answer can be changed with a `RESET_ANSWER` setting on the hub.
- **Settings** (the name button) changes the display name at any time and the password (with the current one). It also shows the fixed login username.
- **Sessions** are remembered automatically, with no checkbox: the HttpOnly cookie lasts 30 days after the player's last visit, and each page load more than a day after the last renewal extends it. Signing out ends it at once. The database keeps only a hash of the session token.
- **Google sign-in** still exists but stays hidden unless a Google client is configured on the hub.

A display name change shows up straight away in the current lobby and on every leaderboard, because stats are stored against the account, not the name. A game already in progress keeps the old name until the next game.

## The admin account

The site has one admin, the account **adrian**. No code grants admin: sign-up and Google sign-in always create ordinary accounts, and `hub/test/data-safety.test.js` fails any change that would let code set the flag. Making another admin takes a hand-run database command (`wrangler d1 execute boardgames --remote --command "UPDATE users SET is_admin = 1 WHERE username = '<name>'"`), which only the Cloudflare account owner can run. Its password can be any length like everyone else's, and the Discord-question reset never works on it, so knowing the answer can't take over the admin. An **Admin** link appears in its header. The admin page:

- lists every registered player with when they joined, when they were last online and how many games they have on record (never passwords or their hashes), and deletes an account after a confirmation, which also removes its scores and friendships and signs it out;
- changes the forgot-password question and its answer, stored in the database so they take effect at once;
- deletes leaderboard scores: a whole game, one player in one game, or one player everywhere;
- lists and resets long-term saves of games that keep them (The Crew's saved campaigns), one at a time or all, through a request signed with that game's own key.

## Lobbies

- Only signed-in players can create one. Codes are four capital letters.
- Up to 20 people can be in a lobby. Names must be unique within the lobby.
- **The host can change.** If the host's connection drops, the lobby waits 30 seconds (so a page refresh is harmless), then passes to the next member in the list who is connected and has an account. It closes only when no account holder is connected. The host can also hand over on purpose with **Make host** next to a connected member with an account. A host who presses **Leave lobby** hands over at once; the button reads **Close lobby** when nobody could take over. Everyone sees "<name> is the host of this lobby now."
- **The game table keeps its own host.** A table already running was built with the host of that moment, so its host-only controls (its settings and its Start) stay with that player until the next game. The lobby says so while the two differ.
- **Spectators.** Anyone can join a lobby at any time, even when a game is running or its setup table is full. They wait in the lobby, see a line about the game ("Azul, Round 3, 12 minutes in"), and are in the next game or rematch with everyone else.
- **The status line.** Players at the table pass the game's status chips to the lobby, at most once every ten seconds, and the last one to report wins. The minutes count from the lobby's Start. A game that shows no chips in the banner gives just its name and the time.
- **Reconnecting.** If the lobby connection drops, a small pill says "Reconnecting…" and the page retries after 1.5, 3, 6 and 12 seconds, then every 15. "Back online" shows when it returns. A refresh reopens the lobby and the game where they were.

## Friends and invites

- **Adding a friend is one click and mutual.** In a lobby, a signed-in player sees **Add friend** next to every other member who has an account (guests have none). One click makes the two players friends both ways, with no request to accept; either one can **Remove** the other from the Friends page, which also removes them from the other's list. A friend already added shows a **Friend** tag instead of the button. The browser never sees account ids of lobby members: it names the member by their place in the lobby, and the lobby itself tells the hub which account that is, and only if the asker is in that lobby too.
- **The Friends page** (`#friends`) lists friends by display name with a green dot for who is on the site now, "In a lobby" when they are in one, and otherwise when they were last seen.
- **Online status.** While the site is open in a visible tab, it sends a heartbeat every 30 seconds that records the time (`users.last_seen`) and the lobby the page is in (`users.party`). A friend counts as online for 75 seconds after their last heartbeat, so closing the tab shows them offline within about a minute.
- **Online friends in the lobby.** Under the member list, the lobby shows friends who are online and not connected to it, each with an **Invite** button. The box stands out when the picked game needs more players.
- **Invites.** A player in a lobby can press **Invite to ABCD** next to any friend on the Friends page too. If the friend has the site open (signed in), a banner appears at the top of their page on their next heartbeat, within 30 seconds: "<name> invited you to lobby ABCD", with **Join** and a dismiss button. Join puts them in that lobby, after asking first if they are in another one. An invite lasts 10 minutes; a new invite from the same player replaces the old one. A friend who opens the site within those 10 minutes still sees it.

## Alerts

When the hub tab is in the background, its title flashes and a soft chime plays for these events: your game is starting, a vote to leave opened, the game ended, a rematch vote reached the host, you became the host, or a friend invited you. Nothing happens while the tab is visible. One switch, **Game alerts**, turns all of it off. It is in account Settings and in the banner's Settings menu, and the choice is stored in the browser (`hub-alerts`). **Browser notifications** are a second switch, off until the player turns it on and the browser grants permission. A background tab still collects invites every 30 seconds, without marking the player online.

There is no "your turn" alert: each game would have to report whose turn it is.

## Picking a game

Every card stays visible. When the host picks one, the lobby checks whether the connected players fit:

| Situation | What happens |
| --- | --- |
| Players fit the game's range | Start is enabled. |
| Fewer than the minimum, game has bots | Start is enabled. A note says bots will fill the remaining seats at the table. |
| Fewer than the minimum, no bots | Start is disabled. A note says how many more people are needed. |
| Bots in the lobby, game has no bots | The game is greyed out on the shelf and can't be picked. Opening it shows "Bots aren't supported for this game." |

**Playable games only.** Any lobby member can tick this under the bot controls, and it applies to everyone in the lobby. While it is on, the shelf shows only games the lobby could start right now, by the same rules as the table above. It counts connected people plus bots, and hides games that seat fewer, games that need more and can't fill seats with bots, and games without bots when the lobby has bots. A line under it says how many games fit.
| More than the maximum | Start is disabled with "Too many players". Someone leaves or the host removes them. |

## Starting: "Start" games and "Set up" games

Every game has exactly one Start press.

- **Games with settings open on their own setup screen.** The lobby's Start opens the table there (the button reads "Set up <game>"). Everyone at the table sees every setting and its value; only the host changes them, then presses the game's own Start. Games with no settings start by themselves. The hub itself no longer shows settings: it can't show what each one does.
- **Joining during setup.** While the table is still on its setup screen, anyone who joins the lobby is seated at it, until it is full. After that, and once the game begins, newcomers wait in the lobby as spectators for the next one.
- **How a game declares them.** Each game folder has a `party.json` (see `shared/party/README.md`, "Game settings and the setup screen"); `node hub/scripts/game-options.mjs` copies it into `games.json` and marks the game `setup`. Each table reports "open", "full" or "begun" to the hub through the same channel as results.
- **Shadows in the Forest's board game.** The host picks "Board game" beside Team and Solo on the table's setup screen; the whole table (seats, latecomers, stats) moves to the original turn-based game. It has no bots, so a table with bots stays on the live game.

Games that fill seats with bots: Shadows in the Forest, Last Call, Long Shot, The Estates, Ticket to Ride, Architects, Sandcastle Open, Porkerface, El Grande, Voidwake, Heat, No Thanks!, Coup, Splendor & Spirits, Modern Art, King of Tokyo, Kaiten Party, Avalon, Tiny Towns, Featherfield, Azul, Castle Combo, Faraway, Gobblet, The Great Dalmuti, Hot Streak, Love Letter, Dice Mogul 2, Magical Athlete, Quacks, Ra, That's Not a Hat and Cliffhoof (Cliffhoof is not on the house template, so its room wires the same loop by hand in `cliffhoof/src/room.js`).

**Server-side bots for house-template games.** `shared/party/bots.js` gives any game on the house room template (see `no-thanks/src/worker.js`) Normal and Hard bots. The game's engine (or the module its worker imports `act` from) exports `botMoves(state, id, level, rng)`: the moves that seat could make now, best first, reading only what that seat could see. `node shared/party/wire-bots.mjs <worker file>` adds the room loop: lobby bots join through the game's own `join`, and the room's alarm plays one bot move about a second apart while a person is connected, taking the first suggestion the rules accept. A game whose bots live beside the engine (`src/bot.js` in Azul, Ra and the other games ported from the first bot branch) has its worker import `botMoves` from there. Dice Mogul 2 and Quacks keep their own rooms: `src/party.js` seats the lobby's bots with the same `addBot`, and the room's alarm plays them. Each of these games has a `test/party-bots.test.*` that seats a ticket's bots and plays a whole game through the room (`shared/party/bot-table-test.mjs`). `node shared/party/bot-sim.mjs <engine> [players] [games]` plays whole games with bots in every seat, fails on any stall, and reports Hard's and Normal's win rates, which is how each game's Hard was tuned to beat its Normal.

**Lobby bots.** The host sets a bot count with the − and + under the member list, and Normal or Hard beside it (the ticket carries the level as `bl`). Bots count toward the game's seats. The ticket carries the count as `b`, and each game seats that many with its own add-bot action through the `addBot` hook of `seatRoom` (El Grande and Last Call do the same in their own seating code). Architects and Sandcastle Open choose their bot seats by their own rules (Architects in its setup, Sandcastle Open's robot fills an odd seat), so they ignore the lobby count. While bots are in the lobby, games without bots are greyed out and can't be picked, and bots can't be added while such a game is picked. `node scripts/e2e-games.mjs --bots 2` checks every bot game end to end.

## Returning to the lobby and switching games

- **After a game ends.** The host's banner shows **Play again**, and **Back to lobby** is the last row of the host's Settings menu. Play again starts the same game at once with everyone connected to the lobby and the lobby's bots, spectators included; a game with settings reopens its setup screen. Everyone else sees **Rematch?** and can vote, and the tally shows under the host's button ("2 of 3 want a rematch"). The vote only informs the host. If the lobby no longer fits the game, Play again is greyed out with the reason under it. Back to lobby brings everyone back to the same lobby; for everyone else that row is greyed out and says the host decides. A host who isn't at the table has Play again and Back to lobby in the lobby column. Players can also use the game's own "play again"; each finished game is recorded.
- **Tonight's tally.** Under the lobby box, **Tonight** lists every game finished in this lobby, newest first, and each person's wins ("Sam 3, Alex 2, Jo 1"). Guests count here by their lobby name. A game with a bot in it is listed as played and gives nobody a point. The tally lives in the lobby and goes when the lobby closes.
- **Guests after a game.** A guest who finished a game sees "Create an account to keep wins like this one" in the lobby, with the sign-up button. Signing up keeps their place in the lobby. The game already finished stays unrecorded for them.
- **During a game.** Anyone playing can press "Back to lobby…" at the bottom of the Settings menu. After a confirmation it starts a vote, and the tally with **Leave** and **Stay** shows in the banner. It passes when a majority of the players who are connected agree (2 of 2, 2 of 3, 3 of 4, 3 of 5). Once enough players vote Stay that a majority is out of reach, the vote is dropped. A game left this way never counts toward anyone's stats.
- **Switching games.** Once back in the lobby, the host clicks another card and presses Start (or Set up). Everyone currently connected goes to the new game together, including people who joined while the last game was running. No new link or code is needed.

## Results and leaderboards

Every game has a `result()` function that returns nothing while the game is running and one standard report when it ends:

- **Versus:** a list of sides with their places. Free-for-all games have one side per player; team games have one side per team. Place 1 wins; ties share a place.
- **Co-op:** the players, and whether the team succeeded.

The hub turns a report into stats with these rules:

- Only accounts get stats. Guests count as real opponents but have no record.
- **Games with bots don't count.** Any bot in the game, from the lobby or added at the table, means the game counts for nobody. A versus game also needs at least one other person (guest or account) on another side.
- **One leaderboard per way of playing.** A game lists its genuinely different modes as boards in `games.json` (`"boards": [{ id, label, modes }]`, main board first). Porkerface (Pepper, Pest Poker, Hogshit), Spot It (party games, time trial), Shadows in the Forest (team, every shadow for itself), Last Call (cards, dice, Gilded Bid) and Wavelength (teams, co-op) have several. Any other mode a game reports (an expansion, a variant, a difficulty) folds into its main board. Results keep the mode they were reported with, and boards are folded when read, so regrouping never rewrites stored data.
- **Columns.** Leaderboards show games played, wins and win rate as separate columns, plus furthest (co-op), fastest (solo, where every run is a win, so wins and win rate are left out) or the game's own score.
- **Your stats.** A summary (games played; win rate, which a click turns into total wins; how many of the hub's games you've played, which a click turns into the list you haven't) and **History**: every game you finished, newest first, scrollable, including bot games and solo runs, which still don't count for rankings. Each row shows the game with its board and type of play (solo, multiplayer or bots), the players you played with, the winner, your score in the game's unit, and your place (win or 1st in green, a loss or dead last in red). History lives in the `history` table (migration 0010), one row per signed-in player per finished game, with the game's seats and winners kept as seats, so names are read when shown: accounts by their current display name, guests always as "Guest", bots as "Bot". The admin can open any player's history from the Players list, which shows only the games, their modes and dates, with Back to return.
- **Guests.** Guests are never saved by name (a match records them as "Guest"), their games are untracked, they can't suggest games or see rankings, and a game that saves progress (The Crew) won't start while a guest is at the table. Reconnecting to a game in progress works as before.
- **Co-op counts** when at least two people played together.
- **Abandoned games never count.** That includes games left by vote, games still running when the host returns everyone to the lobby, and games whose lobby closed.
- **All time, Friends, This month.** Each game's rankings have three tabs. Friends ranks only you and your friends, from your games and theirs against anyone. This month counts results since the 1st, by the viewer's own clock. Extra stats show on All time only.
- Each leaderboard is per game, and per mode where a game has truly different modes. Boards start sorted by win rate (or furthest, or fastest); clicking any column header sorts by that column, and clicking it again flips between ascending and descending.
  - **Versus boards** show each player's record (wins and losses) and win rate, ranked by win rate, then games played. In team games every member of the winning team gets a win.
  - **Co-op boards** show how many games each player has played and the furthest their team got, ranked by furthest, then games played.
  - **Score column.** Games with open-ended money or points add one more figure on the same line: best coins (Beananza), best money (Wits & Wagers, Modern Art, Hot Streak), best score (Cliffhoof, Scrabble, The Estates, Tiny Towns, Featherfield, El Grande), best total (Long Shot), lowest score (No Thanks!, where low wins).
  - **Cactus lifetime points.** Cactus counts every round as a game and adds up each player's round points (low is good). On the Stats page a player can reset only their own Cactus lifetime points, after an "Are you sure?" prompt; their wins and games played stay. Every other leaderboard is lifetime and can't be reset.
  - **Spot It Time Trial.** One player races the standard 55-card deck (a wrong tap costs a 2-second lockout). Fastest times sit on a second "Time Trial" tab of the Spot It leaderboard, beside the regular Rankings tab. Spot It's card now reads 1 to 8 players.
  - **Rounds as games.** Bomb Busters and The Crew count every mission played as one game.

**What "furthest" means in each co-op game:**

| Game | Furthest is |
| --- | --- |
| The Mind | The most levels completed. |
| Just One | The most cards guessed (out of 13). |
| Bomb Busters | The highest mission number won (a lost mission counts as a game played but doesn't raise it). |
| So Clover! | The most points scored. |
| The Crew | The highest mission number won. |
| Wavelength, co-op mode | The most points scored. |

**Extra stats.** A game can also show its own numbers under its rankings. Dice Mogul 2 shows each player's total coins stolen, coins earned and buildings built, and their fastest win. They arrive in the same report as the result, so they add no requests. Other games can switch this on one at a time (see `shared/party/README.md`).

**Team versus games:** Cryptobreak, Avalon (good against evil, with the Rogue rules), Wavelength versus mode, Shadows in the Forest team mode.

**Separate leaderboards by mode:** Wavelength (versus, co-op), Shadows in the Forest (team, solo), Catan (base, Seafarers, Cities & Knights, both), Spot It! (each mini-game), Porkerface (its three games), Last Call (Cards, Dice, Gilded Bid), Cryptid (advanced), Cryptobreak (three-player, laser), Ra (Traders), Beananza (expansion), Wits & Wagers (PvP).

**Games that report more than once per sitting:** Cactus has no final round, so each finished round is one result. The Crew and Bomb Busters report each mission. Spot It! tournaments report each mini-game.

**Early endings that never count:** Spot It! stopped games, Quacks games ended early by vote, Dice Mogul 2 voted draws, Bomb Busters abandoned missions, Beananza agreed draws. (A Last Call round with no winner does count, with every player in second place.)

## How the connections work

```mermaid
sequenceDiagram
  participant Host as Host's browser (hub page)
  participant Lobby as Party object (hub)
  participant DB as D1
  participant Frame as Game iframe (game's own site)
  participant Game as Game Worker
  Host->>Lobby: Start (over the lobby socket)
  Lobby->>DB: record the match and who is playing
  Lobby-->>Host: a signed ticket for each player
  Host->>Frame: load the game with ?ticket=…
  Frame->>Game: redeem the ticket (party-embed.js)
  Game-->>Frame: a normal seat for that player
  Note over Game: everyone is seated from the lobby roster, then the game runs as always
  Game->>Lobby: signed result, over Cloudflare's internal Worker link
  Lobby->>DB: write leaderboard rows (once per game)
  Lobby-->>Host: "Game over", Back to lobby
```

1. **Lobby socket.** Each player's hub page keeps a WebSocket open to their lobby's Durable Object. Member lists, the host, the chosen game, votes, match state, tonight's tally and the running game's status line all travel over it.
2. **Ticket.** When the host starts, the lobby signs one ticket per player. A ticket names the match, the game's room code, the full roster and that player's seat, and expires after 12 hours.
3. **Embed.** The hub page loads the game's own site in an iframe with the ticket. The game's page loads `party-embed.js` first. It trades the ticket for a seat, saves the seat where that game's client already looks for one, hides the game's own top bar and invite links, and sends the game's settings and buttons up to the hub banner. Then the game's own code starts, unchanged.
4. **Seating.** The game Worker checks the ticket's signature, builds the room from the roster the first time (the lobby host is the table host) and gives the player a normal seat token. It refuses anyone not on the roster and refuses ordinary joins to a lobby's table.
5. **Result.** After every move the game Worker checks `result()`. The first time it returns a report, the Worker sends it to the hub through a Cloudflare service binding (an internal Worker-to-Worker link, not the public internet). If delivery fails it retries on the next change at the table. The hub accepts each report once, so a retry can't double-count.
6. **Back to lobby.** The hub marks the match closed. Anything the game reports after that is ignored.

**Keys.** The hub holds one master secret. Each game holds only its own key, derived from the master, so a leaked game key can't forge tickets or results for any other game. Players' browsers never hold a key, so nobody can fake a win.

**Framing.** Some games used to forbid being shown inside another page. Beananza, Cryptobreak, Dice Mogul 2, Quacks and Cliffhoof now allow the hub's address (`boardgames.beancryptomogul.workers.dev`, assumed from the Worker name). If the hub moves to another address, those games' `_headers` or page headers need the new one.

## Modularity: adding and fixing games safely

- Every game is still its own Worker with its own deploy. The deploy workflow only redeploys folders that changed. A broken deploy breaks only that game's frame inside the hub; the shelf, accounts, lobbies and every other game keep working.
- Removing `"party": true` from a game in `games.json` takes it out of lobbies at once (its card then opens its own site), without touching the game.
- Every game's own site still works for standalone tables, exactly as before. Those tables don't use accounts or count toward stats.
- `hub/test/enrolled.test.js` checks every enrolled game's wiring and its single Start. `hub/scripts/e2e-games.mjs` runs a real lobby through any set of running games (`npm run dev -- <games>` starts just those).
- **Adding a game:** write its `result()` with a test, run `node shared/party/enroll.mjs <folder>` (or wire the same pieces by hand for a custom worker), set the embed tag in its page, and add `"party": true` to its card. `shared/party/README.md` has the steps.

## Your data and deploys

Accounts, sessions and every leaderboard live in the D1 database `boardgames`, which is separate from the hub's code. Deploying the hub replaces its code and leaves the database alone. For example, the admin account created at 04:41 UTC on 1 December was still there after the hub redeployed at 04:45.

- **Only migrations change the database,** and they only ever add tables and columns. `hub/test/data-safety.test.js` runs before every hub deploy (in the workflow and in `npm run deploy`) and fails if a migration drops or deletes anything without a `-- keeps-data:` note explaining how the rows survive. It also fails if the hub's database binding changes, which would point the hub at an empty database.
- **Restore point.** Every hub deploy prints a Time Travel bookmark before applying migrations. If something ever goes wrong, `npx wrangler d1 time-travel restore boardgames --bookmark=<id>` puts the data back as it was. Cloudflare keeps this history automatically.
- **Local development** uses its own local copy of the database and never touches production.

## Before the first deploy

Done already:

1. The production D1 database `boardgames` exists (id in `hub/wrangler.jsonc`) with every migration applied.
2. The hub's master `PARTY_SECRET` is set on the `boardgames` Worker and kept locally in `hub/.env.production` (gitignored; keep a copy somewhere safe, since new games' keys are derived from it). Each game Worker that already exists on the account has its own derived key.

Still to do:

3. Merge this branch and let the deploy workflow ship the hub first (games bind to it), then the games. Cactus, Cliffhoof and Last Call had no Worker on the account yet, so after their first deploy run `node scripts/set-game-keys.mjs cactus last-call cliffhoof` from `hub/`.
4. Sign up as **adrian** straight after the hub's first deploy, so nobody else claims the admin name.
5. Optional: Google sign-in (create a Web OAuth client, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the hub).
## Known limits

- No "forgot password" email yet.
- Invites reach a friend only while they have the site open (the banner also shows over a game). A background tab alerts with its title, a chime and, if switched on, a browser notification. There are no emails, and nothing reaches a closed site.
- No "your turn" alert yet. It needs each game to tell the hub whose turn it is.
- A spectator sees the game's status line, not the table.
- The Settings menu can only hold what a game shows as a button in its top bar. A game with its sound or theme elsewhere keeps it there.
- Not yet played end to end through the live hub: most games' full playthroughs, the production addresses and Google's real sign-in. Local checks cover seating, single Start, results, renames, voting and game switching.
- Some games show small seams inside the frame: Set up games show their own setup screen with their own host controls, and a few keep their own small chat or status panels.
- Faraway reports its winner as soon as the game ends, while the score reveal is still animating.
