import { MODULE_ID } from "../../constants.ts";
import { enabled, registerSwitch } from "../common/feature-settings.js";
import { debitHistory, history, stackPath } from "../common/item-identity.js";
import { registerItemPiles } from "./integrations/item-piles.js";
import { count } from "./compatibility.js";

// Provider-managed consumption also changes quantity outside Item Piles. Never debit a second time.
function updateHistory(item, changes) {
  if (!enabled("enableItemStacking") || !item.parent || !history(item).length) return;
  const path = game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE;
  const read = (key) => changes[key] ?? foundry.utils.getProperty(changes, key);
  const next = path && read(path);
  if (!Number.isSafeInteger(next) || next < 0 || next === count(item)) return;
  const supplied = read(stackPath);
  if (supplied?.origins?.reduce((sum, r) => sum + r.quantity, 0) === next) return;
  const patch = debitHistory(item, count(item), count(item) - next);
  if (patch[stackPath]) foundry.utils.setProperty(changes, stackPath, patch[stackPath]);
  else foundry.utils.setProperty(changes, "flags." + MODULE_ID + ".-=stack", null);
}

export const itemStacking = {
  registerSettings() {
    for (const key of [
      "enableItemStacking",
      "stackExactNames",
      "confirmItemStacking",
      "trackStackOrigins",
      "showItemDifferences",
      "protectCustomizedItems",
    ])
      registerSwitch(key);
  },
  activate(host) {
    registerItemPiles(host);
    Hooks.on("preUpdateItem", updateHistory);
  },
};
