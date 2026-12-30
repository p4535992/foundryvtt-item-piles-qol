import { MODULE_ID } from "../../constants.ts";
import { unidentified } from "../identification/index.js";
import { enabled } from "../common/feature-settings.js";
import { isGroupCarrier } from "../common/group-storage.js";
import { combine, history, origin, portion, stackPath } from "../common/item-identity.js";
import { pricePath, readPrice, stackPrice } from "./price.js";

const ignore = new Set([MODULE_ID, "item-piles", "core", "beavers-party-stash"]);
const sensitive = /socket|imbued|enchant|upgrad|runic|ascendant|macro|script|effect|recipe|charges|attune/i;
const plain = (value) => value && typeof value === "object" && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const count = (item) => game.itempiles.API.getItemQuantity(item);

// Only item attributes that can travel with a variant. Keep ownership, effects, placement,
// quantities and system-specific state on the receiving document. Never copy a client's patch.
export function variantFields(item) {
  const { img, system } = item._source ?? item;
  const description = system.description;
  return {
    img,
    price: readPrice(item._source ?? item),
    weight: system.weight,
    rarity: system.rarity,
    description: typeof description === "string" ? description : description?.value,
  };
}

function variantPath(key, item) {
  if (key === "img") return key;
  if (key === "description" && plain(item.system.description)) return "system.description.value";
  return "system." + key;
}

export function eligible(item, reserved = false) {
  const system = item?.system;
  const flags = item?.flags?.["item-piles"]?.item;
  return !!(
    item?.name &&
    item.type &&
    system &&
    !unidentified(item) &&
    !isGroupCarrier(item) &&
    (reserved || !item.flags?.[MODULE_ID]?.pending) &&
    !flags?.hidden &&
    !flags?.vaultExpander &&
    !flags?.isService &&
    !system.container &&
    !system.containerId &&
    !system.contents &&
    !["container", "backpack"].includes(item.type) &&
    !game.itempiles.API.isItemCurrency?.(item) &&
    !game.itempiles.API.isCurrencyHolder?.(item)
  );
}

// SC 2.0.29 writes { gemSubtype: null } even on ordinary items after a quantity
// change. Ignore only this placeholder, never actual slots or unknown SC data.
function emptySocketMetadata(key, flags) {
  return (
    key === "sc-simple-sockets" &&
    plain(flags) &&
    Object.keys(flags).every((field) => field === "gemSubtype" && flags[field] === null)
  );
}

function customized(item) {
  const data = item.system;
  return (
    item.effects?.size ||
    item.effects?.length ||
    data.equipped === true ||
    data.attuned ||
    data.uses?.max ||
    data.runes?.property?.length ||
    data.runes?.potency ||
    data.runes?.striking ||
    data.runes?.resilient ||
    Object.entries(item.flags ?? {}).some(([key, flags]) => sensitive.test(key) && !emptySocketMetadata(key, flags)) ||
    item.flags?.["beavers-crafting"]?.subtype === "Recipe" ||
    item.flags?.fabricate?.roles
  );
}

// Only add absent leaves. Never import management flags, executable metadata or Foundry deletion keys.
function additions(incoming, current, prefix, updates) {
  for (const [key, value] of Object.entries(incoming)) {
    if (!key || key.includes(".") || key.startsWith("-=") || ["__proto__", "prototype", "constructor"].includes(key))
      return false;
    const existing = current?.[key];
    if (same(value, existing)) continue;
    if (sensitive.test(key)) return false;
    const path = prefix + "." + key;
    if (plain(value) && (existing === undefined || plain(existing))) {
      if (!additions(value, existing, path, updates)) return false;
    } else if (existing === undefined) updates[path] = value;
    else return false;
  }
  return true;
}

export function variantDifferences(incoming, existing) {
  return Object.keys(incoming)
    .filter((key) => !same(incoming[key], existing[key]))
    .map((key) => ({ key, incoming: incoming[key], existing: existing[key] }));
}

/** Receiver-local fields stay on the receiver. An incompatible namespace blocks the whole merge. */
export function compare(item, other, target) {
  if (unidentified(item) || unidentified(other)) return { reason: "protected", differences: [], updates: {} };
  const api = game.itempiles.API;
  const updates = {};
  let reason;
  if (item.type !== other.type) reason = "type";
  else if (!api.canItemStack(item, target) || !api.canItemStack(other, target)) reason = "unstackable";
  else if (enabled("protectCustomizedItems") && (customized(item) || customized(other))) reason = "protected";
  const differences = variantDifferences(variantFields(item), variantFields(other));
  const modules = new Set([...Object.keys(item.flags ?? {}), ...Object.keys(other.flags ?? {})]);
  for (const key of modules) {
    if (ignore.has(key)) continue;
    const a = item.flags?.[key],
      b = other.flags?.[key];
    if (same(a, b) || emptySocketMetadata(key, a)) continue;
    if (a !== undefined && !additions({ [key]: a }, { [key]: b }, "flags", updates)) reason ??= "conflict";
  }
  return { reason, differences, updates };
}

export function needsReview(item, other, amount = count(item)) {
  if (unidentified(item) || item.name !== other.name || !eligible(other)) return false;
  const ref = origin(other);
  if (!ref || origin(item) !== ref) return true;
  if (history(other).some((row) => row.uuid !== ref)) return true;
  return (
    history(item).length > 1 && !!portion(item, count(item), amount).taken?.origins.some((row) => row.uuid !== ref)
  );
}

export function incomingHistory(item, amount, total = count(item)) {
  if ((!enabled("enableItemStacking") || !enabled("trackStackOrigins")) && !history(item).length) return;
  return portion(item, total, amount).taken;
}

/** Apply the chosen variant to the receiving stack. Compatible flags always survive either choice. */
export function mergeUpdates(item, other, target, amount, { total = count(item), variant = "incoming" } = {}) {
  if (variant !== "incoming" && variant !== "existing") return;
  const comparison = compare(item, other, target);
  if (comparison.reason || !Number.isSafeInteger(amount + count(other))) return;
  const updates = comparison.updates;
  for (const diff of comparison.differences) {
    if (diff.key === "price") {
      const { price } = stackPrice(diff.incoming, diff.existing);
      if (price !== diff.existing) updates[pricePath()] = structuredClone(price);
    } else if (variant === "incoming" && diff.incoming !== undefined) {
      const path = variantPath(diff.key, other);
      if (path !== game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE) updates[path] = structuredClone(diff.incoming);
    }
  }
  const incoming =
    incomingHistory(item, amount, total) ?? (history(other).length ? portion(item, total, amount).taken : undefined);
  const existing = portion(other, count(other), count(other)).taken;
  const stack = variant === "existing" ? combine(existing, incoming) : combine(incoming, existing);
  if (stack) updates[stackPath] = stack;
  return updates;
}
