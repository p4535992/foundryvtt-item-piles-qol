import { MODULE_ID } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { hiddenPileItem, quantity } from "../common/documents.js";
import { serviceAllowed } from "../common/service-access.js";
import { getVaultLink } from "../common/vault-link.js";
import { materialGroups } from "./catalog.ts";
import { materialKey, matchMaterials } from "./integrations/inventory.ts";

// An owner may control several characters. A grant to one character does not travel with the user.
function canWithdraw(vault, flags, actor, user) {
  if (vault.isOwner && !user.isGM) return true;
  const grants = (flags.vaultAccess ?? []).filter(
    (g) => g.uuid && (g.uuid === user.uuid || g.uuid === actor.uuid || g.uuid === actor.token?.uuid),
  );
  const visible = !flags.restrictVaultAccess || grants.some((g) => g.view !== false);
  return visible && grants.some((g) => g.items?.withdraw === true);
}

function location(vault, user) {
  const link = getVaultLink(vault);
  if (!link) return vault.name;
  if (link.vaultUserId !== user.id) return;
  const bank = link.bankerUuid ? foundry.utils.fromUuidSync(link.bankerUuid) : game.actors.get(link.bankerActorId);
  const data = bank?.getFlag("item-piles", "data");
  if (!data?.enabled || !["banker", "banker-qol"].includes(data.type) || !serviceAllowed(bank, data.type, user, false))
    return;
  return bank.name + " · " + vault.name;
}

/** Only fixed, whole quantities. Never choose between alternative ingredients for the player. */
function shortages(materials) {
  const required = new Map();
  const skip = new Set();
  for (const { parts } of materialGroups(materials)) {
    const [part] = parts;
    if (
      parts.length !== 1 ||
      part.itemUuid === false ||
      part.alternative ||
      !Number.isSafeInteger(part.quantity) ||
      part.quantity <= 0 ||
      !Number.isSafeInteger(part.available) ||
      part.available < 0
    ) {
      for (const option of parts) skip.add(materialKey(option));
      continue;
    }
    const key = materialKey(part);
    if (required.has(key)) skip.add(key);
    required.set(key, part.quantity - part.available);
  }
  for (const [key, amount] of required) if (skip.has(key) || amount <= 0) required.delete(key);
  return required;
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

/** A plan belongs to one source. Only fresh Item Piles documents can contribute to it. */
function planFor(vault, actor, name, matches, missing, names) {
  const lines = [];
  const totals = new Map();
  const remaining = new Map(missing);
  const api = game.itempiles.API;
  const reserved = Array.from(actor.items ?? []).filter((item) => item.getFlag(MODULE_ID, "pending"));
  for (const [key, stacks] of matches) {
    for (const item of stacks) {
      const needed = remaining.get(key);
      if (
        !needed ||
        !item.id ||
        item.parent !== vault ||
        vault.items.get(item.id) !== item ||
        contained(item) ||
        api.isItemInvalid?.(item) ||
        (reserved.length && api.findSimilarItem(reserved, item))
      )
        continue;
      const stock = quantity(item);
      if (!Number.isSafeInteger(stock) || stock < 1) continue;
      const amount = Math.min(needed, stock);
      lines.push({ _id: item.id, key, name: item.name, quantity: amount, stock, revision: item._stats?.modifiedTime });
      totals.set(key, (totals.get(key) ?? 0) + amount);
      remaining.set(key, needed - amount);
    }
  }
  if (!lines.length) return;
  return {
    source: vault.uuid,
    name,
    recipient: actor.name,
    lines,
    totals: [...totals].map(([key, n]) => [names.get(key), n]),
    outstanding: [...remaining].filter(([, n]) => n > 0).map(([key, n]) => [names.get(key), n]),
  };
}

/** Read only matching, visible items. Stored quantities never determine whether a craft can start. */
export function storedMaterials(actor, materials, withdrawals = false, source) {
  const {
    user,
    itempiles: { API: api },
  } = game;
  const parts = materials.filter((p) => p.itemUuid !== false && p.available != null && p.quantity > 0);
  const names = new Map(parts.map((part) => [materialKey(part), part.name]));
  if (!actor?.isOwner || !names.size || !api.isItemPileVault || !api.getActorItems) return;
  const stock = [];
  const missing = shortages(materials);
  const needed = [...missing.values()].reduce((sum, n) => sum + n, 0);
  for (const vault of game.actors.values()) {
    if (source && source !== vault.uuid) continue;
    if (vault.pack || vault === actor || vault.getFlag?.("item-piles", "data")?.type !== "vault") continue;
    try {
      if (!api.isItemPileVault(vault)) continue;
      const flags = api.getActorFlagData(vault);
      if (!canWithdraw(vault, flags, actor, user)) continue;
      const name = location(vault, user);
      if (!name) continue;
      const counts = new Map();
      const items = api
        .getActorItems(vault)
        .filter(
          (item) =>
            !hiddenPileItem(item) &&
            !item.getFlag(MODULE_ID, "pending") &&
            !(flags.vaultExpansion && item.getFlag("item-piles", "item")?.vaultExpander),
        );
      const matches = matchMaterials(parts, items);
      for (const [key, stacks] of matches) {
        for (const item of stacks) {
          const amount = quantity(item);
          if (Number.isFinite(amount) && amount > 0) counts.set(key, (counts.get(key) ?? 0) + amount);
        }
      }
      if (counts.size) {
        const plan = withdrawals && needed ? planFor(vault, actor, name, matches, missing, names) : undefined;
        const amount = plan?.lines.reduce((sum, line) => sum + line.quantity, 0) ?? 0;
        // With remote withdrawals enabled only count units eligible for the actual transfer.
        let covered = amount;
        if (!withdrawals) for (const [key, n] of missing) covered += Math.min(n, counts.get(key) ?? 0);
        const coverage = !covered ? undefined : covered === needed ? "full" : "partial";
        stock.push({ id: vault.uuid, name, counts, amount, coverage, plan });
      }
    } catch (error) {
      logger.debug("Reading workbench storage", error);
    }
  }
  return stock.length ? stock.sort((a, b) => a.name.localeCompare(b.name)) : undefined;
}

/** Validate the displayed stacks again just before the single, logged Item Piles transfer. */
export async function withdrawMaterials(actor, materials, reviewed) {
  const vault = foundry.utils.fromUuidSync(reviewed.source);
  if (!vault || !game.users.activeGM) return "storageChanged";
  const current = storedMaterials(actor, materials, true, reviewed.source)?.[0]?.plan;
  if (!current || JSON.stringify(current) !== JSON.stringify(reviewed)) return "storageChanged";
  const entries = current.lines.map(({ _id, quantity }) => ({ _id, quantity }));
  const result = await game.itempiles.API.transferItems(vault, actor, entries);
  if (result === false) return "storageChanged";
  if (!Array.isArray(result) || !result.length) return "partial";
  // Item Piles returns deltas for the recipient's stacks, whose IDs may differ from the source.
  const totals = new Map();
  for (const { name, quantity } of current.lines) totals.set(name, (totals.get(name) ?? 0) + quantity);
  for (const delta of result) {
    const name = delta.item?.name;
    if (!totals.has(name) || !Number.isSafeInteger(delta.quantity)) return "partial";
    totals.set(name, totals.get(name) - delta.quantity);
  }
  return [...totals.values()].every((n) => n === 0) ? "withdrawn" : "partial";
}
