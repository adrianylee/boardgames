# Source coverage

`data/sources.json` identifies the supplied 12-page 2023 English rulebook by filename and SHA-256. Page references mean PDF page numbers. Its prose and diagrams were checked separately because several values are icons rather than extractable text.

The rulebook establishes the base turn structure, scoring, movement restrictions, the two-player dummy, the short game, and several optional modules. It explains named special effects. It does not enumerate all 41 base Action-card faces, their stack positions, copy counts, and placement allowances. It also does not expose the full recruitment table on Power cards. The pictured fan of Power cards shows their backs.

A scenario pack makes core rules runnable for tests. It is not an authentic complete base deck. Standard play must require a verified content pack rather than substituting repeated example cards. The engine's capability documentation identifies supported player counts, effects, and modules. Unsupported modules must fail explicitly.

The engine and its data use mechanical IDs. Source labels remain for comparison with the rulebook. No theme, website, transport layer, or deployment is included.

## Verification boundaries

A passing core test verifies the behavior it exercises. It does not verify the missing deck inventory. A card named in the rulebook is not enough to establish the rest of that card's face.

Base King's-region protection is described as absolute on page 6. Optional cards on page 12 explicitly override it. Base support must not silently enable those exceptions. A future implementation should add a separate tested capability for each optional effect.

The supplied rulebook does not explicitly settle a dummy choice between equally large Action cards or the last partial batch of dummy pieces. Any chosen interpretation belongs in the engine capability documentation, not in a claim of source verification.
