/** Features shipped in this build. Each owns its settings and entry points. @module */
import { transfers } from "./transfers/index.js";
import { sceneLoot } from "./scene-loot/index.js";

export const features = [transfers, sceneLoot];
