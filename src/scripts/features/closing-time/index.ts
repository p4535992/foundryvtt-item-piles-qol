import type { ItemPilesHost } from "../../integrations/index.ts";
import { registerSelection } from "./settings.ts";
import { registerGuards } from "./targets/guards.js";
import { synchronize } from "./runtime/sync.js";
import { registerEditor } from "./ui/status.js";
let active = false;
export const closingTime = {
  /** Install the single world selector and GM editor entry points at init. */
  registerSettings() {
    registerSelection();
    registerEditor();
  },
  /** Connect service access checks and start synchronization once Item Piles is ready. */
  activate(host: ItemPilesHost) {
    if (active) return;
    active = true;
    registerGuards(host);
    synchronize();
  },
};
