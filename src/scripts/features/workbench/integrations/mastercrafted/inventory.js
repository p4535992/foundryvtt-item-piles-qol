import { MODULE_ID } from "../../../../constants.ts";
import { hiddenPileItem, quantity } from "../../../common/documents.js";
import { debitHistory, history, inventoryView, sources } from "../../../common/item-identity.js";
import { ingredientPools, stackByName } from "../inventory.ts";
import { usableItem } from "../../../identification/index.js";

function uniqueParts(parts) {
  const byName = new Map();
  for (const part of parts) {
    if (!part.name || part.itemUuid === false || part.sourceRequired || part.alternative || byName.has(part.name))
      return;
    byName.set(part.name, part);
  }
  return byName;
}

// A merged document's native source can represent only part of its stock, or none of it.
function matchingQuantity(item, stock, reference) {
  if (!reference) return 0;
  const rows = history(item);
  if (rows.length && rows.reduce((sum, row) => sum + row.quantity, 0) === stock)
    return rows.reduce((sum, row) => sum + (row.uuid === reference ? row.quantity : 0), 0);
  return item.uuid === reference || sources(item).includes(reference) ? stock : 0;
}

/** Spend matching lots across the whole pool before falling back to exact names. */
function spend(pool, remaining, updates, ids) {
  let cost = pool.total - remaining;
  if (!Number.isSafeInteger(remaining) || remaining < 0 || cost <= 0 || pool.spent)
    throw new Error("Invalid workbench ingredient debit");
  const debits = pool.lines.map(({ item, stock }) => {
    const amount = Math.min(cost, matchingQuantity(item, stock, pool.reference));
    cost -= amount;
    return amount;
  });
  for (const [index, { item, stock }] of pool.lines.entries()) {
    const extra = Math.min(cost, stock - debits[index]);
    cost -= extra;
    const amount = debits[index] + extra;
    if (!amount) continue;
    if (amount === stock) ids.push(item.id);
    else
      updates.push({ _id: item.id, [pool.path]: stock - amount, ...debitHistory(item, stock, amount, pool.reference) });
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
    if (
      !usableItem(item, "Workbench") ||
      (byName.has(item.name) && (hiddenPileItem(item) || item.getFlag(MODULE_ID, "pending")))
    )
      exclude.add(item.id);
  }
  const project = ([name, stacks]) => {
    const ref = byName.get(name)?.itemUuid;
    return (
      stacks.length > 1 ||
      (ref &&
        stacks.length === 1 &&
        (history(stacks[0]).length > 1 || (stacks[0].uuid !== ref && !sources(stacks[0]).includes(ref))))
    );
  };
  const groups = Array.from(matched).filter(project);
  if (!exclude.size && !groups.length) return actor;
  const items = new foundry.utils.Collection();
  for (const item of actor.items) if (!exclude.has(item.id)) items.set(item.id, item);
  for (const [name, stacks] of groups) {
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
    pools.set(first.id, { path, lines, total, name, reference: part.itemUuid, spent: false });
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
          !usableItem(item, "Workbench") ||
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
