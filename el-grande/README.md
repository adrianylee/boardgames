# El Grande rules framework

A headless JavaScript game engine, behavior tests, and a source-linked rule set. No theme, UI, server, hosting configuration, or deployment is included.

## Run

Use Node 22 or newer. No third-party JavaScript dependencies are required.

```sh
cd el-grande
npm test
```

See [ENGINE.md](ENGINE.md) for setup, commands, state phases, player views, and runnable scenario examples. Scenario mode is explicit. It does not claim to contain every original game component.

## Read

- [Core rules](CORE_RULES.md) explains setup, play, scoring, and source references.
- [Engine API and capabilities](ENGINE.md) defines the implemented mechanics and unsupported options.
- [Verification record](VERIFICATION.md) records the tested artifact and source checks.
- [Source notes](SOURCE_NOTES.md) records missing components and unresolved interpretations.
- [Theme interface](THEME_INTERFACE.md) explains how to add display labels and assets later without changing mechanics.
- `data/sources.json` identifies the exact supplied PDFs by SHA-256.

## Content status

Base 3-5 player engine. The two-player dummy and expansion setups are explicitly unsupported. Standard setup needs the missing complete deck and recruitment table.

The default standard setup rejects absent required content. A caller-supplied content pack is structurally validated. Structural validation cannot certify that its values match physical cards. Keep source citations when completing content, and add tests for any newly implemented effects.

Keep authoritative engine state private. Send clients only `getPlayerView` output. A future theme changes presentation keys and assets through [theme.schema.json](theme.schema.json), not costs, IDs, points, or effects.
