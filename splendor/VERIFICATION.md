# Verification record

Verified on November 23, 2026 against the integrated repository files.

- `26` behavior tests passed for this game with no failures or skips.
- The combined run passed all 93 tests across the three requested engines.
- An independent read-only review checked correctness, hidden information, rejected-command atomicity, and declared source limits.
- Full scenario games reached scoring through legal commands with inventory invariants. Scenario content is explicitly identified.

Engine SHA-256 at verification: `86c1bd1286293fff243e53285936e9f739db983c5b4f8d6ad27b9dde358a9c84`.

The source comparator matched all 90 development rows field for field, including costs, points, bonus color, page, and row. Four source-visible Nobles are included; six requirements remain missing.

Run `npm test` in this folder to repeat the behavior checks. Source-comparison scripts, where supplied, require `pypdf` and the original PDFs. See `SOURCE_NOTES.md` and `ENGINE.md` for exact unsupported content and interpretations. A passing test does not certify an absent production deck or an unsupported rule.

The presentation overlay contract is separate from mechanical state. No theme, UI, server, hosting configuration, or deployment was created.
