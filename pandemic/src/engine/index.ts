// Full engine surface: the base game plus the Legacy rules. `api.ts` re-exports the four contract functions from here.
// Base-only consumers (the Cloudflare worker) import `./base.ts` instead.
import './base.ts';
import './legacy/index.ts';

export * from './base.ts';
export type { LegacyExtras, SetupOptions } from './setup.ts';
export * from './extensions.ts';
