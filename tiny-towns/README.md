# Tiny Towns rules framework

A headless JavaScript game engine, behavior tests, and a source-linked rule set for Tiny Towns and its Fortune expansion. No theme, UI, server, hosting configuration, or deployment is included here.

## Run

Use Node 22 or newer. No third-party JavaScript dependencies are required.

```sh
cd tiny-towns
npm test
```

See [ENGINE.md](ENGINE.md) for setup options, actions, phases and player views.

## Read

- [Core rules](CORE_RULES.md) explains setup, rounds, scoring, Fortune, Town Hall and Solo with page references.
- [Engine API and capabilities](ENGINE.md) defines the implemented mechanics and the unsupported ones.
- [Verification record](VERIFICATION.md) records the tested artifact and source checks.
- [Source notes](SOURCE_NOTES.md) records where each card value comes from, the rule questions for the user, and every interpretation.
- [Theme interface](THEME_INTERFACE.md) explains how to add display labels and assets without changing mechanics.
- `data/sources.json` identifies the exact supplied PDFs by SHA-256.

## Content status

Every card is implemented from the user's card photos and the rulebook clarifications: 25 base buildings, 14 base monuments, 12 Fortune buildings and 10 Fortune monuments. Fort Ironweed, Grove University, Silva Forum and the Abbey have no photo and keep recalled values. See SOURCE_NOTES.md for these and for the rule questions waiting on the user.

Keep authoritative engine state private. Send clients only `getPlayerView` output. A theme changes presentation keys and assets through [theme.schema.json](theme.schema.json), not patterns, costs or scores.
