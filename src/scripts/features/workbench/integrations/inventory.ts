import { hiddenPileItem, quantity } from "../../common/documents.js";
import { MODULE_ID } from "../../../constants.ts";

/** Count visible items by name for display. Only the crafting module can decide whether they qualify. */
export function inventoryCount(actor: Actor, name: string) {
  return Array.from(actor.items)
    .filter((owned) => owned.name === name && !hiddenPileItem(owned) && !owned.getFlag(MODULE_ID, "pending"))
    .reduce((sum, owned) => sum + quantity(owned), 0);
}
