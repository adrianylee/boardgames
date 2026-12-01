# Avalon implementation shape

One serializable authoritative room owns the roster, private roles, quest cards, and pending decision. Its phase chooses the legal command set. Every external command runs against a cloned state and commits only after validation, so rejected actions leave the room untouched.

The alternative was a general game framework with a separate module per expansion. That would split the quest card and victory rules across independent writers. A single engine keeps those interactions visible. The browser receives a purpose-built player projection and a command form description, never the authoritative state. The same engine powers the local demo and multiplayer tables.

The public engine module contains rules, not credentials or room state. `src/engine.js` reexports it for the Worker and local server. Four presentation layouts consume the same player projection and legal forms.

Model the Domain selects explicit phases, a role registry, and ordered plot windows. Prove It Works selects scenario tests for composed expansions, complete games at every player count, and real room transport checks.
