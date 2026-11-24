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
- [Source notes](SOURCE_NOTES.md) records the card values the PDFs do not print, the unimplemented cards and every interpretation.
- [Theme interface](THEME_INTERFACE.md) explains how to add display labels and assets without changing mechanics.
- `data/sources.json` identifies the exact supplied PDFs by SHA-256.

## Content status

All 25 base buildings have patterns and scoring. All 12 documented base monuments have patterns. Ten have effects and are dealt. Opaleye's Watch and Statue of the Bondmaker wait on the user and are never dealt. Fortune coins are implemented, along with Root Cellar and Tithe Barn. Nine Fortune buildings, Mine and every Fortune monument are not, because their card text is not legible in the PDFs. See SOURCE_NOTES.md before relying on a value marked `recalled, unverified` or `recalled, pending user confirmation`. Its "Pending user confirmation" section lists them all.

Keep authoritative engine state private. Send clients only `getPlayerView` output. A theme changes presentation keys and assets through [theme.schema.json](theme.schema.json), not patterns, costs or scores.
