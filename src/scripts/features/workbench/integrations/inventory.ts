import { hiddenPileItem, quantity } from "../../common/documents.js";
import { enabled } from "../../common/feature-settings.js";
import { MODULE_ID } from "../../../constants.ts";
import type { CraftPart } from "./types.ts";

/** Foundry fields used to identify a visible stack in an inventory or vault. */
export type StockItem = Pick<Item, "name" | "img" | "type" | "_stats" | "getFlag"> & { uuid: string | null };
const reference = (uuid: string) => "\0" + uuid;

/** World policy for ordinary ingredients only. Native recipes and tools keep their IDs. */
export const stackByName = () => enabled("workbenchStackIngredientsByName");

/** The grouping key is local to the current recipe and inventory. */
export function materialKey(part: CraftPart, byName = stackByName()) {
  return part.itemUuid && (!byName || !part.name || part.sourceRequired) ? reference(part.itemUuid) : part.name;
}

function sources(item: StockItem) {
  return [item._stats?.compendiumSource, item._stats?.duplicateSource, item.getFlag("core", "sourceId")].filter(
    (id): id is string => typeof id === "string" && !!id,
  );
}

function sameOrigin(stacks: StockItem[]) {
  if (stacks.length === 1) return true;
  const [first] = stacks;
  const ids = sources(first);
  if (ids.length) return ids.some((id) => stacks.every((item) => sources(item).includes(id)));
  return stacks.every(
    (item) => item.uuid === first.uuid && !sources(item).length && item.type === first.type && item.img === first.img,
  );
}

/** Prefer native references, then append exact-name substitutes. Each physical stack belongs to one pool. */
export function matchMaterials<T extends StockItem>(parts: CraftPart[], items: T[], byName = stackByName()) {
  const keys = new Map<string, CraftPart>();
  const names = new Map<string, Set<string>>();
  const strict = new Set<string>();
  for (const part of parts) {
    if (part.itemUuid === false) continue;
    if (part.sourceRequired && part.itemUuid) strict.add(part.name);
    const key = materialKey(part, false);
    keys.set(key, part);
    if (!names.has(part.name)) names.set(part.name, new Set());
    names.get(part.name)!.add(key);
  }
  const matched = new Map<string, T[]>();
  const fallback = new Map<string, T[]>();
  for (const item of items) {
    const candidates = names.get(item.name);
    if (byName && !strict.has(item.name)) {
      if (!item.name || !candidates) continue;
      const preferred = [item.uuid, ...sources(item)].some((id) => id && candidates.has(reference(id)));
      const pool = preferred ? matched : fallback;
      if (!pool.has(item.name)) pool.set(item.name, []);
      pool.get(item.name)!.push(item);
      continue;
    }
    const refs = sources(item);
    const direct = item.uuid && keys.has(reference(item.uuid));
    const origins = new Set(refs.filter((id) => keys.has(reference(id))));
    if (!direct && origins.size > 1) continue;
    const exact = direct ? item.uuid : origins.values().next().value;
    if (exact) {
      const key = materialKey(keys.get(reference(exact))!, byName);
      if (!matched.has(key)) matched.set(key, []);
      matched.get(key)!.push(item);
      continue;
    }
    if (byName || candidates?.size !== 1) continue;
    const [key] = candidates;
    if (keys.get(key)?.itemUuid && refs.length) continue;
    if (!fallback.has(key)) fallback.set(key, []);
    fallback.get(key)!.push(item);
  }
  for (const [key, stacks] of fallback) {
    if (byName) matched.set(key, [...(matched.get(key) ?? []), ...stacks]);
    else if (!matched.has(key) && sameOrigin(stacks)) matched.set(key, stacks);
  }
  return matched;
}

/** Some modules re-read the real actor on the GM client. Keep their verified counts authoritative. */
export function nativeRequirements(actor: Actor, parts: CraftPart[]): CraftPart[] {
  if (!stackByName()) return parts;
  const strict = parts.filter((p) => p.sourceRequired && p.available != null && p.itemUuid);
  if (!strict.length) return parts;
  const named = withInventory(
    actor,
    strict.map((p) => ({ ...p, sourceRequired: false })),
    true,
  );
  const totals = new Map(named.map((p) => [p.name, p.available]));
  return parts.map((part) => {
    const namedStock = totals.get(part.name);
    return part.sourceRequired && part.available != null && namedStock && namedStock > part.available
      ? { ...part, namedStock }
      : part;
  });
}

/** Resolve only the visitor's usable stacks against this recipe's native references. */
export function ingredientPools(actor: Actor, parts: CraftPart[], byName = stackByName()) {
  const items = Array.from(actor.items).filter(
    (owned) => !hiddenPileItem(owned) && !owned.getFlag(MODULE_ID, "pending"),
  );
  return matchMaterials(parts, items, byName);
}

/** Project the visiting character's visible inventory without changing the native recipe. */
export function withInventory(actor: Actor, parts: CraftPart[], byName = stackByName()) {
  if (!parts.length) return parts;
  const matches = ingredientPools(actor, parts, byName);
  return parts.map((part) => {
    if (part.itemUuid === false) return part;
    const available = (matches.get(materialKey(part, byName)) ?? []).reduce((sum, item) => sum + quantity(item), 0);
    return { ...part, available };
  });
}
