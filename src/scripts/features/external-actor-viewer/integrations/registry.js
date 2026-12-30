import { dnd5e } from "./dnd5e/index.js";
import { tidy5e } from "./tidy5e-sheet/index.js";
import { pf2e } from "./pf2e/index.js";
import { blackFlag } from "./black-flag/index.js";

const providers = [tidy5e, dnd5e, pf2e, blackFlag];
export function mobileProvider(runtime, actor) {
  return providers.find((provider) => provider.isActive(runtime, actor));
}
