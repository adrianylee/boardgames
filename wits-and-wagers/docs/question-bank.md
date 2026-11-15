# Question bank

The active deck is hand-written: about 2,580 estimation questions in `data/bank/*.tsv`, weighted toward
pop culture and news from 2016 onward. Music, film, TV and games make up roughly
half; the rest covers sport, technology, business, science, space, food, travel and everyday trivia.
Question shapes vary — ages, distances, prices, durations, counts, player numbers and in-game stats —
and "In what year…" questions are kept under a quarter of the deck.

Each line is `category|difficulty|subject|answer|unit|prompt|source`. The source is a Wikipedia
article name or any full https URL (fan wikis such as Fandom, Bulbapedia or the Minecraft Wiki, and
official sites). Players see the link after the reveal.

The `v3-*.tsv` files add, for each slider group (Music, Culture, Sports, Business, Technology, Science,
Everyday, Geography, Demographics), 50 easy, 125 medium and 25 hard cards:

- **Easy**: features, percentages and basic stats about the 5–10 most popular things in the group,
  mostly from the last 5–10 years — something a casual person has a feel for.
- **Medium**: things people have heard of (the top 10–100) with a specific number they will mostly
  be guessing at.
- **Hard**: obscure people, companies, animals and records from any era.

`v3-nba.tsv` is a separate **NBA** group with its own slider (100 easy, 100 medium, 50 hard): team,
conference, tournament, game and jersey numbers; all-time player and team stats; and G League,
arena, mascot, halftime and broadcaster trivia. The Sports group can still draw NBA cards.

The builder rejects a prompt that contains its own answer, a run time in brackets, or an unfinished
placeholder. Answers were written from general knowledge, not fetched from the source pages, so check
the linked source if a card looks wrong.

Rebuild after editing:

```sh
node scripts/build-bank.mjs
```

The script assigns stable IDs, names the publisher from the URL, drops duplicate prompts and facts,
and prints the category, difficulty and date-question balance. `--retire` first copies the current
deck into `data/questions-retired.json`, so rooms already in play can still resolve their cards.

The previous 2,309-card deck (built from public datasets by `scripts/refresh_deck.py`) is retired.
Those scripts would overwrite the hand-written deck, so do not run them without reason.