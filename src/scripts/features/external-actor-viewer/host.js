// Keep the Foundry viewer independent of Item Piles-specific visibility and storage rules.
import { MODULE_ID, translationKey } from "../../constants.ts";
import { isGroupInventory, isGroupCarrier } from "../common/group-storage.js";
import { unidentified } from "../identification/index.js";
export { MODULE_ID, translationKey };
export function isCharacter(actor) {
  return (
    actor?.isOwner &&
    !actor.pack &&
    !actor.isToken &&
    game.actors?.get?.(actor.id) === actor &&
    game.settings.get(MODULE_ID, "enableMobileSheet") &&
    !isGroupInventory(actor) &&
    !game.itempiles.API.isValidItemPile(actor)
  );
}
export function canInspect(item) {
  return (
    !!item &&
    !item.getFlag("item-piles", "item")?.hidden &&
    !item.getFlag(MODULE_ID, "pending") &&
    !isGroupCarrier(item) &&
    !unidentified(item)
  );
}
