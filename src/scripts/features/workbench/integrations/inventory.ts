import { hiddenPileItem, quantity } from "../../common/documents.js";
import { MODULE_ID } from "../../../constants.ts";
import type { CraftPart } from "./types.ts";

/** Foundry fields used to identify a visible stack in an inventory or vault. */
export type StockItem = Pick<Item, "name" | "img" | "type" | "_stats" | "getFlag"> & { uuid: string | null };
const reference = (uuid: string) => "\0" + uuid;

/** Keep different native items separate even if their display names coincide. */
export function materialKey(part: CraftPart) {
  return part.itemUuid ? reference(part.itemUuid) : part.name;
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

/** Match each stack at most once. A name cannot override a conflicting document source. */
export function matchMaterials<T extends StockItem>(parts: CraftPart[], items: T[]) {
  const keys = new Map<string, CraftPart>();
  const names = new Map<string, Set<string>>();
  for (const part of parts) {
    if (part.itemUuid === false) continue;
    const key = materialKey(part);
    keys.set(key, part);
    if (!names.has(part.name)) names.set(part.name, new Set());
    names.get(part.name)!.add(key);
  }
  const matched = new Map<string, T[]>();
  const fallback = new Map<string, T[]>();
  for (const item of items) {
    const refs = sources(item);
    const direct = item.uuid && keys.has(reference(item.uuid));
    const origins = new Set(refs.filter((id) => keys.has(reference(id))));
    if (!direct && origins.size > 1) continue;
    const exact = direct ? item.uuid : origins.values().next().value;
    if (exact) {
      const key = reference(exact);
      if (!matched.has(key)) matched.set(key, []);
      matched.get(key)!.push(item);
      continue;
    }
    const candidates = names.get(item.name);
    if (candidates?.size !== 1) continue;
    const [key] = candidates;
    if (keys.get(key)?.itemUuid && refs.length) continue;
    if (!fallback.has(key)) fallback.set(key, []);
    fallback.get(key)!.push(item);
  }
  for (const [key, stacks] of fallback) {
    if (!matched.has(key) && sameOrigin(stacks)) matched.set(key, stacks);
  }
  return matched;
}

/** Project the visiting character's visible inventory without changing the native recipe. */
export function withInventory(actor: Actor, parts: CraftPart[]) {
  if (!parts.length) return parts;
  const items = Array.from(actor.items).filter(
    (owned) => !hiddenPileItem(owned) && !owned.getFlag(MODULE_ID, "pending"),
  );
  const matches = matchMaterials(parts, items);
  return parts.map((part) => {
    if (part.itemUuid === false) return part;
    const available = (matches.get(materialKey(part)) ?? []).reduce((sum, item) => sum + quantity(item), 0);
    return { ...part, available };
  });
}
