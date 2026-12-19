import { MODULE_ID } from "../../constants.ts";

const official = "item_piles_auctioneer";

/** Build the flag update for one User, house Actor or token's own ActorDelta. */
export function auctionTransition(flags, houses, toQoL) {
  const [from, to] = toQoL ? [official, MODULE_ID] : [MODULE_ID, official];
  const patch = {};
  const uuids = new Set(houses.map((house) => house.uuid));
  for (const key of ["auctions", "bids", "buyouts"]) {
    const source = flags?.[from]?.[key] ?? [];
    const reference = (row) => (key === "auctions" ? row.uuid : row.auctionUuid);
    // Both modules identify a lot by listing ID, complete house UUID and seller User ID.
    const belongs = (row) => {
      const parts = reference(row)?.split("-");
      return parts?.length >= 3 && uuids.has(parts.slice(1, -1).join("-"));
    };
    const moving = source.filter(belongs);
    if (!moving.length) continue;
    const merged = [...(flags?.[to]?.[key] ?? [])];
    for (const row of moving) {
      const match = merged.find(
        (other) => reference(other) === reference(row) && (key === "auctions" || row.id === other.id),
      );
      if (match && !foundry.utils.equals(match, row)) {
        throw new Error(`Conflicting ${key}: ${reference(row)} (${row.id}).`);
      }
      if (!match) merged.push(row);
    }
    patch[`flags.${to}.${key}`] = merged;
    patch[`flags.${from}.${key}`] = source.filter((row) => !belongs(row));
  }
  // The upstream selection is keyed by Actor ID, which several unlinked tokens can share.
  for (const { id } of houses) {
    const selection = flags?.[from]?.["user-auctioneer"]?.[id];
    if (selection && selection !== flags?.[to]?.["user-auctioneer"]?.[id]) {
      patch[`flags.${to}.user-auctioneer.${id}`] = selection;
    }
  }
  return patch;
}
