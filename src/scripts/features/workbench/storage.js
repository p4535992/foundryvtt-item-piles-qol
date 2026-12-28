import { MODULE_ID } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { quantity } from "../common/documents.js";
import { contained, transferable, transferStacks, vaultsFor } from "../common/vault-storage.js";
import { materialGroups } from "./catalog.ts";
import { materialKey, matchMaterials } from "./integrations/inventory.ts";

export { contained };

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

/** A plan belongs to one source. Only fresh Item Piles documents can contribute to it. */
function planFor(vault, actor, name, matches, missing, names) {
  const lines = [];
  const totals = new Map();
  const remaining = new Map(missing);
  const reserved = Array.from(actor.items ?? []).filter((item) => item.getFlag(MODULE_ID, "pending"));
  for (const [key, stacks] of matches) {
    for (const item of stacks) {
      const needed = remaining.get(key);
      if (!needed || !transferable(actor, vault, item, reserved)) continue;
      const stock = quantity(item);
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
  const parts = materials.filter((p) => p.itemUuid !== false && p.available != null && p.quantity > 0);
  const names = new Map(parts.map((part) => [materialKey(part), part.name]));
  if (!actor?.isOwner || !names.size) return;
  const stock = [];
  const missing = shortages(materials);
  const needed = [...missing.values()].reduce((sum, n) => sum + n, 0);
  for (const { vault, name, items } of vaultsFor(actor, source)) {
    try {
      const counts = new Map();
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
  return transferStacks(vault, actor, current.lines);
}
