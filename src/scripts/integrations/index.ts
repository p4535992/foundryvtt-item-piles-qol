/** Foundry ready precedes this event. Item Piles publishes it after initializing its own services. */
export const ITEM_PILES_READY = "item-piles-ready";

export interface ItemPilesHost {
  API?: { isValidItemPile?: unknown; transferItems?: unknown };
  hooks?: { ITEM?: { PRE_DROP_DETERMINED?: string; PRE_GIVE?: string } };
}

/** Fail the public readiness promise if the required host was not enabled. */
export function assertItemPilesActive() {
  if (!game.modules.get("item-piles")?.active) throw new Error("Item Piles must be enabled in this world.");
}

/** Read the public host object only after its ready signal, without importing private Item Piles code. */
export function requireItemPiles() {
  assertItemPilesActive();
  const host = (game as typeof game & { itempiles?: ItemPilesHost }).itempiles;
  if (typeof host?.API?.isValidItemPile !== "function" || typeof host.API.transferItems !== "function") {
    throw new Error("The Item Piles inventory API is unavailable.");
  }
  return host;
}
