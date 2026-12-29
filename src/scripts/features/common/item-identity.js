import { MODULE_ID } from "../../constants.ts";

const valid = (id) => typeof id === "string" && id.length > 0;
export const stackPath = "flags." + MODULE_ID + ".stack";

// Foundry defines actor.items as a non-configurable own property. Bind other methods to the real document.
export function inventoryView(actor, items, methods) {
  return new Proxy(Object.create(actor), {
    get(_target, key) {
      if (key === "items") return items;
      if (Object.hasOwn(methods, key)) return methods[key];
      const value = actor[key];
      return typeof value === "function" && key !== "constructor" ? value.bind(actor) : value;
    },
  });
}

/** Native references only. Imported history is never proof of a strict recipe match. */
export function sources(item) {
  return [
    item._stats?.compendiumSource,
    item._stats?.duplicateSource,
    item.flags?.core?.sourceId ?? item.getFlag?.("core", "sourceId"),
  ].filter(valid);
}

export function history(item) {
  const rows = item.flags?.[MODULE_ID]?.stack?.origins;
  return Array.isArray(rows)
    ? rows.filter((row) => valid(row?.uuid) && Number.isSafeInteger(row.quantity) && row.quantity > 0)
    : [];
}

export function origin(item) {
  const ref = history(item)[0]?.uuid ?? sources(item)[0] ?? item.uuid;
  if (ref) return ref;
  // addItems may pass a plain world Item rather than an embedded document.
  const world = item._id && globalThis.game?.items?.get(item._id);
  return world && world.type === item.type && world.name === item.name ? world.uuid : null;
}

/** One finite pool. Spend the requested source first, then the remaining lots in order. */
export function portion(item, total, amount, preferred) {
  const rows = history(item);
  const known = rows.reduce((sum, row) => sum + row.quantity, 0);
  const uuid = origin(item);
  if (
    !uuid ||
    !Number.isSafeInteger(total) ||
    total < 1 ||
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    amount > total
  )
    return {};
  // A third-party edit without a ledger update must never invent additional units.
  if (known !== total) rows.splice(0, rows.length, { uuid, quantity: total });
  // A recipe's preferred source affects this debit only. Preserve the operator's order on the remainder.
  const left = rows.map(({ uuid, quantity }) => ({ uuid, quantity }));
  const order = preferred
    ? [...left].sort((a, b) => Number(b.uuid === preferred) - Number(a.uuid === preferred))
    : left;
  const taken = [];
  for (const row of order) {
    const n = Math.min(row.quantity, amount);
    if (n) taken.push({ uuid: row.uuid, quantity: n });
    row.quantity -= n;
    amount -= n;
  }
  return { taken: ledger(taken), left: ledger(left.filter((row) => row.quantity > 0)) };
}

function ledger(rows) {
  if (!rows.length) return;
  const counts = new Map();
  for (const { uuid, quantity } of rows) counts.set(uuid, (counts.get(uuid) ?? 0) + quantity);
  return { preferredSource: rows[0].uuid, origins: Array.from(counts, ([uuid, quantity]) => ({ uuid, quantity })) };
}

export function combine(incoming, existing) {
  if (incoming && existing) return ledger([...incoming.origins, ...existing.origins]);
}

export function debitHistory(item, total, amount, preferred) {
  if (!history(item).length || total <= amount) return {};
  const { left } = portion(item, total, amount, preferred);
  return left ? { [stackPath]: left } : {};
}
