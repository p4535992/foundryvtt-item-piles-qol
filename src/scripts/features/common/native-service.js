import { translationKey } from "../../constants.ts";

/** Shared labels for the merchant and container controls. */
export const serviceLabel = (key, data = {}) => game.i18n.format(translationKey("NativeService." + key), data);

export const directoryPanels = new Map([
  ["merchant", "Merchants"],
  ["banker", "Banks"],
  ["auctioneer", "Auctions"],
  ["workbench", "Workbenches"],
  ["pile", "Loot"],
  ["container", "Loot"],
  ["vault", "Vaults"],
]);

/** The trade directory groups by family. The GM's actor directory also shows the interface variant. */
export function serviceFamily(type) {
  return ["banker-qol", "auctioneer-qol", "workbench-qol"].includes(type) ? type.slice(0, -4) : type;
}

/** Only the QoL variant registers a crafting station. Other modules can own a plain "workbench". */
export function directoryPanel(type) {
  if (type !== "workbench") return directoryPanels.get(serviceFamily(type));
}
