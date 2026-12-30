/** Item Piles inventory rules and Foundry document operations. @module */
import { MODULE_ID } from "../../constants.ts";
import { unidentified } from "../identification/index.js";
import { getSetting } from "../../settings.ts";
import { quantity } from "../common/documents.js";
import { inventoryBatch } from "../common/inventory-actions.js";
import { isGroupCarrier, isGroupInventory } from "../common/group-storage.js";
import { debitHistory, history } from "../common/item-identity.js";
import { eligible, incomingHistory, mergeUpdates } from "../item-stacking/compatibility.js";
import { active, changed, resolveChoice } from "../item-stacking/service.js";

/** Resolve a world or synthetic token document synchronously for cancellable drop hooks. */
export function resolveDocument(uuid) {
  if (typeof uuid !== "string" || uuid.startsWith("Compendium.")) return null;
  return foundry.utils.fromUuidSync(uuid);
}

/** Match live, embedded character inventory, including synthetic token actors. */
export function validItem(item) {
  if (
    item?.documentName !== "Item" ||
    item.parent?.documentName !== "Actor" ||
    item.parent.pack ||
    isGroupCarrier(item) ||
    isGroupInventory(item.parent) ||
    item.parent.items.get(item.id) !== item
  )
    return false;
  const excluded = getSetting("excludedItemTypes")
    .split(",")
    .map((type) => type.trim().toLowerCase());
  return !excluded.includes(item.type.toLowerCase()) && !game.itempiles.API.isItemInvalid(item);
}

/** Leave Item Piles' own pile, vault and merchant drops to the dependency. */
export function canTransfer(item, target) {
  return (
    target?.documentName === "Actor" &&
    !target.pack &&
    !isGroupInventory(target) &&
    validItem(item) &&
    item.parent.uuid !== target.uuid &&
    !game.itempiles.API.isValidItemPile(item.parent) &&
    !game.itempiles.API.isValidItemPile(target)
  );
}

/** Require a positive whole number that the source can supply. */
export function available(item, amount) {
  return Number.isSafeInteger(amount) && amount > 0 && amount <= quantity(item);
}

/** Keep containers and their contents on the sheet's native transfer path. */
export function hasContainerRelation(item) {
  return Boolean(
    item.container ||
    item.system?.container ||
    item.system?.containerId ||
    item.system?.contents ||
    item.contents ||
    ["container", "backpack"].includes(item.type),
  );
}

/** Present ordinary inventory entries that Item Piles can transfer by id. */
export function selectableItems(source) {
  if (!source?.isOwner || source.pack || game.itempiles.API.isValidItemPile(source)) return [];
  return game.itempiles.API.getActorItems(source).filter(
    (item) =>
      validItem(item) && !hasContainerRelation(item) && !item.getFlag(MODULE_ID, "pending") && available(item, 1),
  );
}

/** Select an active player owner, preferring the user assigned to the character. */
export function recipientFor(target) {
  const owners = game.users.filter((user) => user.active && !user.isGM && target.testUserPermission(user, "OWNER"));
  return (
    owners.find((user) => user.character?.uuid === target.uuid) ?? owners.sort((a, b) => a.id.localeCompare(b.id))[0]
  );
}

/** Generate the source half of an inventory move, removing its reservation on commit. */
export function debitOperation(item, amount) {
  const remaining = quantity(item) - amount;
  if (!remaining) return { action: "delete", documentName: "Item", parent: item.parent, ids: [item.id] };
  /** @type {string} */
  const quantityPath = game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE;
  return {
    action: "update",
    documentName: "Item",
    parent: item.parent,
    updates: [
      {
        _id: item.id,
        [quantityPath]: remaining,
        ...debitHistory(item, quantity(item), amount),
        [`flags.${MODULE_ID}.-=pending`]: null,
      },
    ],
  };
}

/** Build a target mutation using the active system's comparison and quantity rules. */
export function creditOperation(item, target, amount, merge, decision) {
  const api = game.itempiles.API;
  const path = api.ITEM_QUANTITY_ATTRIBUTE;
  const data = item.toObject();
  delete data._id;
  if (data.flags) delete data.flags[MODULE_ID];
  const hasQuantity = path && foundry.utils.hasProperty(data, path);
  if (hasQuantity) foundry.utils.setProperty(data, path, amount);
  const stack = incomingHistory(item, amount);
  if (stack) (data.flags ??= {})[MODULE_ID] = { stack };
  if (decision && unidentified(item)) throw changed();
  if (hasQuantity && merge && !unidentified(item) && (decision || api.canItemStack(item, target))) {
    const stacking = active();
    const candidates = target.items.filter(
      (other) =>
        !unidentified(other) &&
        !other.getFlag(MODULE_ID, "pending") &&
        (!stacking || eligible(other)) &&
        api.canItemStack(other, target),
    );
    const match = decision
      ? resolveChoice(target, item, decision, amount, [], true)
      : api.findSimilarItem(candidates, data);
    if (match) {
      const updates =
        decision || history(match).length || history(item).length
          ? mergeUpdates(item, match, target, amount, { variant: decision?.variant ?? "existing" })
          : {};
      if (!updates || !candidates.includes(match)) throw changed();
      return {
        action: "update",
        documentName: "Item",
        parent: target,
        updates: [{ _id: match.id, [path]: quantity(match) + amount, ...updates }],
      };
    }
  }
  return { action: "create", documentName: "Item", parent: target, data: [data] };
}

/** Reject a batch canceled by a document hook before acknowledging a transfer. */
export async function writeBatch(operations) {
  const results = await inventoryBatch(operations);
  if (results?.length !== operations.length || results.some((docs) => !docs?.length))
    throw new Error("Inventory write canceled");
}
