import { translationKey } from "../../constants.ts";

/** Shared labels for the merchant and container controls. */
export const serviceLabel = (key, data = {}) => game.i18n.format(translationKey("NativeService." + key), data);

export const directoryPanels = new Map([
  ["merchant", "Merchants"],
  ["banker", "Banks"],
  ["auctioneer", "Auctions"],
  ["pile", "Loot"],
  ["container", "Loot"],
  ["vault", "Vaults"],
]);

/** The trade directory groups by family. The GM's actor directory also shows the interface variant. */
export function serviceFamily(type) {
  return type === "banker-qol" || type === "auctioneer-qol" ? type.slice(0, -4) : type;
}
