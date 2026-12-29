import { translationKey } from "../../constants.ts";
import { tableItems, hasBetterTables } from "../common/table-items.js";
import { documentSearch } from "../../lib/document-search.js";
import { editableActor } from "../common/documents.js";
import { enabled, serviceEnabled } from "../common/feature-settings.js";

export const message = (key, data = {}) => game.i18n.format(translationKey("Builder." + key), data);
export const kinds = ["merchant", "auctioneer-qol", "pile"];

/** Stage all results before changing the actor. Reusing the preview never draws a table twice. */
export async function drawStock(actor, selections) {
  if (!enabled("enablePileBuilder") || !editableActor(actor)) throw new Error(message("ActorUnavailable"));
  const tables = await Promise.all(
    selections.map(async ({ uuid, draws }) => {
      const table = await foundry.utils.fromUuid(uuid);
      if (table?.documentName !== "RollTable" || !Number.isSafeInteger(draws) || draws < 1)
        throw new Error(message("InvalidTable"));
      return { table, draws };
    }),
  );
  const entries = [],
    empty = [],
    skipped = [];
  const brt = game.modules.get("better-rolltables");
  let items;
  for (const { table, draws } of tables) {
    if (!enabled("enablePileBuilder")) throw new Error(message("ActorUnavailable"));
    const before = entries.length;
    if (brt?.active && !hasBetterTables()) throw new Error(message("BrtUnavailable"));
    const result = await tableItems(
      table,
      draws,
      !!brt?.active,
      () => (items ??= documentSearch("Item", message("World"))),
    );
    entries.push(...result.entries);
    skipped.push(...result.skipped);
    if (entries.length === before) empty.push(table.name);
  }
  return { entries, empty, skipped };
}

export async function applyStock(actor, type, entries) {
  if (!enabled("enablePileBuilder") || !serviceEnabled(type) || !editableActor(actor) || !kinds.includes(type))
    throw new Error(message("ActorUnavailable"));
  const api = game.itempiles.API;
  const configured = () => api.isValidItemPile(actor) && api.getActorFlagData(actor).type === type;
  if (!configured()) {
    await api.updateItemPile(actor, { enabled: true, type });
    if (!configured()) throw new Error(message("ConversionFailed"));
  }
  if (entries.length) {
    const added = await api.addItems(actor, foundry.utils.deepClone(entries), { removeExistingActorItems: false });
    if (!added?.length) throw new Error(message("StockFailed"));
  }
}
