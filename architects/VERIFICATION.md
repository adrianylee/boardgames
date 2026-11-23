# Verification record

Verified on November 23, 2026 against the integrated repository files.

- `40` behavior tests passed for this game with no failures or skips.
- The combined run passed all 93 tests across the three requested engines.
- An independent read-only review checked correctness, hidden information, rejected-command atomicity, and declared source limits.
- Full scenario games reached scoring through legal commands with inventory invariants. Scenario content is explicitly identified.

Engine SHA-256 at verification: `c7fe896effceb791397abd8c89a4e51d4ddc3342ab1a6adc106fc58f12c67ac6`.

The source comparator matched all 88 Building, 45 Apprentice, and 22 player-power descriptions against the supplied PDFs and checked their SHA-256 digests. Six Strongman abilities are preserved separately as expansion references.

Run `npm test` in this folder to repeat the behavior checks. Source-comparison scripts, where supplied, require `pypdf` and the original PDFs. See `SOURCE_NOTES.md` and `ENGINE.md` for exact unsupported content and interpretations. A passing test does not certify an absent production deck or an unsupported rule.

The presentation overlay contract is separate from mechanical state. No theme, UI, server, hosting configuration, or deployment was created.
