# Selected game release

Five separate Cloudflare Workers are linked from the existing hub. The previous 26 entries are preserved.

- wavelength: https://wavelength.beancryptomogul.workers.dev/ — version 249306b3-cf94-4f7d-b1d4-1b4628ac53a0
- scrabble: https://scrabble.beancryptomogul.workers.dev/ — version 0cabbe7d-5808-4c87-8147-8a61fb850577
- king-of-tokyo: https://king-of-tokyo.beancryptomogul.workers.dev/ — version 7808cb19-0cf6-43f8-8874-832e06d60bb1
- so-clover: https://so-clover.beancryptomogul.workers.dev/ — version 997a2826-d663-4c15-a0c2-f4c2bffb91eb
- the-mind: https://the-mind.beancryptomogul.workers.dev/ — version 30cb0fdf-5fb0-4fb4-97f4-4e58ec2f1997

## Verification

87 selected rules tests passed. Five real remote multiplayer checks passed, including private state, actions, reconnect, and an entire two-player Mind run. Scrabble remote OSPD validation accepted AN and rejected UA without committing invalid tiles.

Run `node hub/scripts/verify-selected.mjs --remote` from the repository root with Node.js 22 or newer to rerun the checks. Temporary evidence is stored under hub/.deploy.

Production defaults are Radio Club, Reading Room, Noir City with Wickedness, Herbarium, and Sand & Silence. Known original/provisional component catalogs and physical-device calibration limits are documented in individual game READMEs and Legal/Rules dialogs.

Toy Battle and Coup were left unchanged. Challengers card art is a separate uncommitted preview pending review.
