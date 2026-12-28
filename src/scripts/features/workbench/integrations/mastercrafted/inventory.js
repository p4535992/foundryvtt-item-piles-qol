import { MODULE_ID } from "../../../../constants.ts";
import { hiddenPileItem, quantity } from "../../../common/documents.js";
import { ingredientPools, stackByName } from "../inventory.ts";

// Supply only the selected module with a different items collection. Keep Foundry document
// methods bound to their real receiver, including private fields and embedded document writes.
function inventoryView(actor, items, methods) {
  // Foundry defines actor.items as a non-configurable own property.
  return new Proxy(Object.create(actor), {
    get(_target, key) {
      if (key === "items") return items;
      if (Object.hasOwn(methods, key)) return methods[key];
      const value = actor[key];
      return typeof value === "function" && key !== "constructor" ? value.bind(actor) : value;
    },
  });
}

function uniqueParts(parts) {
  const byName = new Map();
  for (const part of parts) {
    if (!part.name || part.itemUuid === false || part.alternative || byName.has(part.name)) return;
    byName.set(part.name, part);
  }
  return byName;
}

/** Translate a provider's requested quantity change to the original stacks, native source first. */
function spend(pool, remaining, updates, ids) {
  let cost = pool.total - remaining;
  if (!Number.isSafeInteger(remaining) || remaining < 0 || cost <= 0 || pool.spent)
    throw new Error("Invalid workbench ingredient debit");
  for (const { item, stock } of pool.lines) {
    if (!cost) break;
    if (cost >= stock) ids.push(item.id);
    else updates.push({ _id: item.id, [pool.path]: stock - cost });
    cost -= Math.min(cost, stock);
  }
  pool.spent = true;
}

/**
 * Mastercrafted 7.0.5 reads a single matching item. Give it a transient stack per fixed cost.
 * Only explicit provider update/delete calls debit stock, including on a failed check.
 */
export function stackedInventory(actor, parts, products = []) {
  if (!parts?.length || !stackByName()) return actor;
  const path = game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE;
  const byName = uniqueParts(parts);
  if (!path || !byName || products.some((p) => byName.has(p.name))) return actor;
  const pools = new Map();
  const matched = ingredientPools(actor, parts, true);
  const exclude = new Set();
  for (const item of actor.items) {
    if (byName.has(item.name) && (hiddenPileItem(item) || item.getFlag(MODULE_ID, "pending"))) exclude.add(item.id);
  }
  if (!exclude.size && !Array.from(matched.values()).some((stacks) => stacks.length > 1)) return actor;
  const items = new foundry.utils.Collection();
  for (const item of actor.items) if (!exclude.has(item.id)) items.set(item.id, item);
  for (const [name, stacks] of matched) {
    if (stacks.length < 2) continue;
    const part = byName.get(name);
    const lines = stacks.map((item) => ({ item, stock: quantity(item), revision: item._stats?.modifiedTime }));
    const total = lines.reduce((sum, line) => sum + line.stock, 0);
    if (!Number.isSafeInteger(total) || lines.some(({ stock }) => !Number.isSafeInteger(stock) || stock < 1))
      return actor;
    const [first, ...others] = stacks;
    const changes = { [path]: total };
    if (part.itemUuid) changes["flags.core.sourceId"] = part.itemUuid;
    const combined = first.clone(changes, { keepId: true });
    if (quantity(combined) !== total) return actor;
    for (const item of others) items.delete(item.id);
    items.set(first.id, combined);
    pools.set(first.id, { path, lines, total, name, spent: false });
  }

  function checkStock() {
    for (const { name, lines, spent } of pools.values()) {
      if (spent) continue;
      for (const { item, stock, revision } of lines) {
        if (
          !actor.isOwner ||
          actor.items.get(item.id) !== item ||
          item.name !== name ||
          item._stats?.modifiedTime !== revision ||
          quantity(item) !== stock ||
          hiddenPileItem(item) ||
          item.getFlag(MODULE_ID, "pending")
        )
          throw new Error("Workbench ingredients changed during crafting");
      }
    }
  }

  async function apply(type, changes, options, remove) {
    checkStock();
    const method = remove ? "deleteEmbeddedDocuments" : "updateEmbeddedDocuments";
    if (type !== "Item" || !changes.some((change) => pools.has(remove ? change : change._id)))
      return actor[method](type, changes, options);
    const updates = [];
    const ids = [];
    for (const change of changes) {
      const pool = pools.get(remove ? change : change._id);
      if (!pool) (remove ? ids : updates).push(change);
      else spend(pool, remove ? 0 : change[path], updates, ids);
    }
    const base = { ...options, documentName: "Item", parent: actor };
    const operations = [];
    if (updates.length) operations.push({ ...base, action: "update", updates });
    if (ids.length) operations.push({ ...base, action: "delete", ids });
    const result = await foundry.documents.modifyBatch(operations);
    if (result?.flat().length !== updates.length + ids.length) throw new Error("Workbench inventory update cancelled");
    return result.flat();
  }

  return inventoryView(actor, items, {
    updateEmbeddedDocuments: (type, changes, options) => apply(type, changes, options, false),
    deleteEmbeddedDocuments: (type, ids, options) => apply(type, ids, options, true),
    createEmbeddedDocuments: (...args) => {
      checkStock();
      return actor.createEmbeddedDocuments(...args);
    },
  });
}
