# Verification record

Verified on November 23, 2026 against the integrated repository files.

- `27` behavior tests passed for this game with no failures or skips.
- The combined run passed all 93 tests across the three requested engines.
- An independent read-only review checked correctness, hidden information, rejected-command atomicity, and declared source limits.
- Full scenario games reached scoring through legal commands with inventory invariants. Scenario content is explicitly identified.

Engine SHA-256 at verification: `c7dc3ccd00b59fcb488cfb9113b43eeb9981f8f0abb71b47901eaa13dd784c0a`.

The rulebook examples and rule conditions are mapped to behavior tests in ENGINE.md. The complete production deck and recruitment table are absent, so they are not claimed as verified.

Run `npm test` in this folder to repeat the behavior checks. Source-comparison scripts, where supplied, require `pypdf` and the original PDFs. See `SOURCE_NOTES.md` and `ENGINE.md` for exact unsupported content and interpretations. A passing test does not certify an absent production deck or an unsupported rule.

The presentation overlay contract is separate from mechanical state. No theme, UI, server, hosting configuration, or deployment was created.
