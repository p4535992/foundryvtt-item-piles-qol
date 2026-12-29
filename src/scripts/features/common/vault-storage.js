import { MODULE_ID } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { hiddenPileItem, quantity } from "./documents.js";
import { serviceAllowed } from "./service-access.js";
import { getVaultLink, linkedBank, offersMaterials } from "./vault-link.js";
import { groupStores, isGroupInventory, isGroupCarrier } from "./group-storage.js";
// An owner may control several characters. A grant to one character does not travel with the user.
export function vaultPermissions(vault, flags, actor, user, admin = false) {
  const owner = user.isGM ? admin : vault.isOwner;
  const grants = (flags.vaultAccess ?? []).filter(
    (g) => g.uuid && (g.uuid === user.uuid || g.uuid === actor?.uuid || g.uuid === actor?.token?.uuid),
  );
  const view = owner || !flags.restrictVaultAccess || grants.some((g) => g.view !== false);
  const allows = (category, action) => view && (owner || grants.some((g) => g[category]?.[action] === true));
  return {
    view,
    deposit: allows("items", "deposit"),
    withdraw: allows("items", "withdraw"),
    coinsIn: allows("currencies", "deposit"),
    coinsOut: allows("currencies", "withdraw"),
  };
}

function location(vault, user) {
  if (!offersMaterials(vault)) return;
  const link = getVaultLink(vault);
  if (!link) return vault.name;
  if (link.vaultUserId !== user.id) return;
  const bank = linkedBank(link);
  if (!offersMaterials(bank)) return;
  const data = bank?.getFlag("item-piles", "data");
  if (!data?.enabled || !["banker", "banker-qol"].includes(data.type) || !serviceAllowed(bank, data.type, user, false))
    return;
  return bank.name + " · " + vault.name;
}

/** Leave bags, items inside bags and pending transfers to their original workflows. */
export function contained(item) {
  return !!(
    item.container ||
    item.system?.container ||
    item.system?.containerId ||
    item.system?.contents ||
    item.contents ||
    ["container", "backpack"].includes(item.type)
  );
}

/** Return accessible sources for this actor only. The caller must re-read them before a transfer. */
export function* vaultsFor(actor, source) {
  const {
    user,
    itempiles: { API: api },
  } = game;
  if (!actor?.isOwner || !api.isItemPileVault || !api.getActorItems) return;
  for (const vault of game.actors.values()) {
    if (source && source !== vault.uuid) continue;
    if (
      vault.pack ||
      vault === actor ||
      isGroupInventory(vault) ||
      vault.getFlag?.("item-piles", "data")?.type !== "vault"
    )
      continue;
    try {
      if (!api.isItemPileVault(vault)) continue;
      const flags = api.getActorFlagData(vault);
      if (!vaultPermissions(vault, flags, actor, user).withdraw) continue;
      const name = location(vault, user);
      if (!name) continue;

      const items = api
        .getActorItems(vault)
        .filter(
          (item) =>
            !hiddenPileItem(item) &&
            !isGroupCarrier(item) &&
            !item.getFlag(MODULE_ID, "pending") &&
            !(flags.vaultExpansion && item.getFlag("item-piles", "item")?.vaultExpander),
        );

      yield { vault, name, items };
    } catch (error) {
      logger.debug("Reading available vaults", error);
    }
  }
  for (const entry of groupStores("materials", actor)) {
    if (!source || entry.vault.uuid === source) yield entry;
  }
}

/** Exclude documents which cannot be transferred into this inventory safely. */
export function transferable(
  actor,
  vault,
  item,
  reserved = Array.from(actor.items ?? []).filter((i) => i.getFlag(MODULE_ID, "pending")),
) {
  const api = game.itempiles.API;
  return (
    !!item?.id &&
    item.parent === vault &&
    vault.items.get(item.id) === item &&
    !contained(item) &&
    !api.isItemInvalid?.(item) &&
    !(reserved.length && api.findSimilarItem(reserved, item)) &&
    Number.isSafeInteger(quantity(item)) &&
    quantity(item) > 0
  );
}

/** Submit reviewed stacks in one logged transfer and compare the reported deltas. */
export async function transferStacks(vault, actor, lines) {
  if (!game.users.activeGM || !lines.length) return "storageChanged";
  if (isGroupInventory(vault) || (game.itempiles.API.isItemPileVault && !game.itempiles.API.isItemPileVault(vault))) {
    const source = groupStores("materials", actor).find((s) => s.vault === vault);
    return source ? source.withdraw(lines) : "storageChanged";
  }
  if (!offersMaterials(vault) || !offersMaterials(linkedBank(getVaultLink(vault)))) return "storageChanged";
  const entries = lines.map(({ _id, quantity }) => ({ _id, quantity }));
  const result = await game.itempiles.API.transferItems(vault, actor, entries);
  if (result === false) return "storageChanged";
  if (!Array.isArray(result) || !result.length) return "partial";
  // Item Piles returns deltas for the recipient's stacks, whose IDs may differ from the source.
  const totals = new Map();
  for (const { name, quantity } of lines) totals.set(name, (totals.get(name) ?? 0) + quantity);
  for (const delta of result) {
    const name = delta.item?.name;
    if (!totals.has(name) || !Number.isSafeInteger(delta.quantity)) return "partial";
    totals.set(name, totals.get(name) - delta.quantity);
  }
  return [...totals.values()].every((n) => n === 0) ? "withdrawn" : "partial";
}
