import { MODULE_ID } from "../../constants.ts";
import { searchableItem } from "../common/item-search.js";
import { hiddenPileItem, quantity } from "../common/documents.js";
import { isGroupCarrier } from "../common/group-storage.js";
import { contained, transferable } from "../common/vault-storage.js";

export const protectedItem = (item) =>
  !item ||
  isGroupCarrier(item) ||
  hiddenPileItem(item) ||
  !!item.getFlag(MODULE_ID, "pending") ||
  !!item.getFlag("item-piles", "item")?.vaultExpander;

export function items(provider, source, target) {
  const reserved = Array.from(target.items).filter(protectedItem);
  return game.itempiles.API.getActorItems(source).filter(
    (item) =>
      !protectedItem(item) && transferable(target, source, item, reserved) && provider.accepts?.(item) !== false,
  );
}
export function stock(provider, source, target) {
  const entries = items(provider, source, target).map((i) => ({
    id: "item:" + i.id,
    ...searchableItem(i),
    quantity: quantity(i),
    coin: false,
    revision: i._stats?.modifiedTime,
  }));
  const coins = provider.coins(source).filter((c) => {
    if (!Number.isSafeInteger(c.quantity) || c.quantity <= 0) return false;
    if (!c.id.startsWith("item:")) return true;
    const item = source.items.get(c.id.slice(5));
    return !protectedItem(item) && !contained(item);
  });
  const currencyIds = new Set(coins.map((c) => c.id));
  return [...coins, ...entries.filter((r) => !currencyIds.has(r.id)).sort((a, b) => a.name.localeCompare(b.name))];
}
export function allowed(access, direction, row) {
  if (direction === "deposit") return row.coin ? access.coinsIn : access.deposit;
  if (direction === "withdraw") return row.coin ? access.coinsOut : access.withdraw;
  return false;
}
export function matches(row, reviewed, amount) {
  return (
    row &&
    row.id === reviewed.id &&
    row.coin === reviewed.coin &&
    row.name === reviewed.name &&
    row.quantity === reviewed.quantity &&
    row.revision === reviewed.revision &&
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    amount <= row.quantity
  );
}
