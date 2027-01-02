import { audit } from "../common/audit.js";
import { translationKey } from "../../constants.ts";
import { documentSearch } from "../../lib/document-search.js";
import { editableActor } from "../common/documents.js";
import { universalMerchantEnabled } from "./index.js";
import { renderSheet } from "../common/document-sheet.ts";
import { completed } from "../common/payments.js";
import { publicText } from "../common/public-text.js";
import { stockEntry } from "../common/table-items.js";

const text = (key, data = {}) => game.i18n.format(translationKey("UniversalMerchant." + key), data);
const busy = new Set();
export function checkActor(actor) {
  if (!universalMerchantEnabled() || !editableActor(actor)) throw new Error(text("Unavailable"));
}

// Only accept top-level items from the current snapshot. Never use a translated label as an identifier.
async function resolve(actor, row) {
  checkActor(actor);
  if (!row) throw new Error(text("Changed"));
  const item = await foundry.utils.fromUuid(row.uuid);
  checkActor(actor);
  const pack = row.pack && game.packs.get(row.pack);
  if (
    item?.documentName !== "Item" ||
    item.uuid !== row.uuid ||
    item.parent ||
    (row.pack
      ? !pack?.visible || pack.documentName !== "Item" || !pack.index.has(item.id)
      : game.items.get(item.id) !== item || !item.visible)
  )
    throw new Error(text("Changed"));
  return item;
}

function stackable(item, actor) {
  const api = game.itempiles.API;
  return (
    !!api.ITEM_QUANTITY_ATTRIBUTE &&
    foundry.utils.hasProperty(item, api.ITEM_QUANTITY_ATTRIBUTE) &&
    api.canItemStack(item, actor)
  );
}

// No merchant actor is saved. An ordinary actor supplies the world's default currencies for the quote.
function priceFor(actor, item, quantity) {
  const api = game.itempiles.API;
  if (api.isValidItemPile(actor)) return;
  try {
    const path = api.QUANTITY_FOR_PRICE_ATTRIBUTE;
    if (path && Number(foundry.utils.getProperty(item, path) ?? 1) !== 1) return;
    const [price] = api.getPricesForItem(item, { seller: actor, buyer: actor, quantity });
    if (
      !price?.primary ||
      price.free ||
      !price.priceString ||
      !Number.isFinite(price.totalCost) ||
      price.totalCost <= 0 ||
      price.prices.some((entry) => entry.secondary)
    )
      return;
    const payment = api.getPaymentData(price.totalCost, { target: actor });
    return { label: price.priceString, cost: price.totalCost, payment };
  } catch {
    // Unsupported item types and non-standard currencies still allow a deliberate GM grant.
    return;
  }
}

async function deliver(actor, row, version, quantity, cost) {
  checkActor(actor);
  if (busy.has(actor.uuid)) throw new Error(text("Busy"));
  busy.add(actor.uuid);
  try {
    const item = await resolve(actor, row);
    if (
      item._stats?.modifiedTime !== version ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      (quantity !== 1 && !stackable(item, actor))
    )
      throw new Error(text("Changed"));
    const entry = stockEntry(item);
    entry.quantity = quantity;
    entry.item._stats ??= {};
    if (row.pack) entry.item._stats.compendiumSource = item.uuid;
    else entry.item._stats.duplicateSource = item.uuid;
    const api = game.itempiles.API;
    let result;
    if (api.isValidItemPile(actor)) {
      if (cost != null) throw new Error(text("Changed"));
      result = await api.addItems(actor, [entry]);
    } else {
      const transaction = new (game.itempiles.Transaction ?? api.Transaction)(actor);
      await transaction.appendItemChanges([entry]);
      // Stacking can wait for an operator. Price and funds must still be valid after that dialog.
      if ((await resolve(actor, row)) !== item || item._stats?.modifiedTime !== version)
        throw new Error(text("Changed"));
      // Item Piles reports a newly created item in itemDeltas only after commit.
      const { itemsToCreate, itemDeltas } = transaction.prepare();
      if (!itemsToCreate.length && !itemDeltas.some((delta) => delta.quantity > 0)) throw new Error(text("Cancelled"));
      if (cost != null) {
        const quote = priceFor(actor, item, quantity);
        if (!quote || quote.cost !== cost || !quote.payment.canBuy) throw new Error(text("Changed"));
        const { finalPrices, buyerChange } = quote.payment;
        if (!finalPrices.some((price) => price.quantity > 0)) throw new Error(text("Changed"));
        await transaction.appendCurrencyChanges(finalPrices, { remove: true });
        await transaction.appendCurrencyChanges(buyerChange);
      }
      checkActor(actor);
      result = await transaction.commit();
    }
    if (!completed(result)) throw new Error(text("Cancelled"));
    audit(actor, cost == null ? "GRANT" : "BUY", {
      provider: "Universal Merchant",
      item: item.name,
      itemUuid: item.uuid,
      quantity,
      value: cost == null ? "" : String(cost),
    });
    ui.notifications.info(text("Done", { actor: actor.name, item: item.name, quantity }));
  } finally {
    busy.delete(actor.uuid);
  }
}

export async function catalog(actor) {
  checkActor(actor);
  const search = await documentSearch("Item", text("World"), { allowPartial: true });
  checkActor(actor);
  const rows = new Map();
  const first = new Map();
  for (const row of search.browse("")) {
    // The same pack can contain multiple entries with identical names and artwork.
    const key = JSON.stringify([row.source, row.type, row.name]);
    const other = first.get(key);
    if (other) {
      other.variant = other.uuid.split(".").at(-1);
      row.variant = row.uuid.split(".").at(-1);
    } else first.set(key, row);
    rows.set(row.uuid, row);
  }
  return {
    skipped: search.skipped,
    /** Search the catalog by name or alias. Pass an empty string to list all indexed items. */
    browse: search.browse,
    /** Resolve a UUID from this catalog and return item details and a quote function for the selected actor. */
    async inspect(uuid) {
      const row = rows.get(uuid);
      const item = await resolve(actor, row);
      const version = item._stats?.modifiedTime;
      const description = item.system?.description;
      return {
        ...row,
        name: item.name,
        img: item.img,
        stackable: stackable(item, actor),
        description: publicText(description?.value ?? description)?.replace(/&Reference\[([^\]]+)\]/gu, "$1"),
        show: async () => renderSheet(await resolve(actor, row)),
        quote(quantity) {
          checkActor(actor);
          const price = priceFor(actor, item, quantity);
          return {
            label: price?.label,
            buy: price?.payment.canBuy ? () => deliver(actor, row, version, quantity, price.cost) : undefined,
            give: () => deliver(actor, row, version, quantity),
          };
        },
      };
    },
  };
}
