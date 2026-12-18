/** Features shipped in this build. Each owns its settings and entry points. @module */
import { transfers } from "./transfers/index.js";
import { sceneLoot } from "./scene-loot/index.js";

import type { ItemPilesHost } from "../integrations/index.ts";

export interface Feature {
  /** Register preferences and early controls during init. */
  registerSettings(): void;
  /** Connect any optional handlers once the host is ready. */
  activate?(host: ItemPilesHost): void;
}

export const features: readonly Feature[] = [transfers, sceneLoot];
