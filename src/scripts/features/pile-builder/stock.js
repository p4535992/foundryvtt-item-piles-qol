import { translationKey } from "../../constants.ts";
import { documentSearch } from "../../lib/document-search.js";
import { editableActor } from "../common/documents.js";
import { enabled, serviceEnabled } from "../common/feature-settings.js";

export const message = (key, data = {}) => game.i18n.format(translationKey("Builder." + key), data);
export const kinds = ["merchant", "auctioneer-qol", "pile"];

function stockEntry(value) {
  const item = value.toObject?.() ?? foundry.utils.deepClone(value);
  // Embedded ids belong to the source document, and may collide with unrelated stock.
  delete item._id;
  const path = game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE;
  const quantity = path ? Number(foundry.utils.getProperty(item, path) ?? 1) : 1;
  return { item, quantity: quantity > 0 && Number.isFinite(quantity) ? quantity : 1 };
}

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
    if (brt?.active) {
      if (typeof brt.api?.retrieveItemsDataFromRollTableResult !== "function")
        throw new Error(message("BrtUnavailable"));
      const results = await brt.api.retrieveItemsDataFromRollTableResult({
        table,
        options: {
          rollsAmount: draws,
          timesToRoll: draws,
          recursive: true,
          displayChat: false,
          resetTable: false,
          preserveSources: true,
        },
      });
      for (const data of results) entries.push(stockEntry(data));
    } else {
      const { results } = await table.drawMany(draws, { recursive: true, displayChat: false });
      for (const result of results) {
        let doc;
        if (result.documentUuid) doc = await foundry.utils.fromUuid(result.documentUuid, { relative: table });
        else {
          const label =
            result.name ||
            new DOMParser().parseFromString(result.description || "", "text/html").body.textContent.trim();
          if (label) {
            items ??= await documentSearch("Item", message("World"));
            const matches = items.exact(label);
            if (matches.length === 1) doc = await foundry.utils.fromUuid(matches[0].uuid);
          }
        }
        if (doc?.documentName === "Item") entries.push(stockEntry(doc));
        else skipped.push(result.name || table.name);
      }
    }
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
