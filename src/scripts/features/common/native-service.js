import { translationKey } from "../../constants.ts";

/** Shared labels for the merchant and container controls. */
export const serviceLabel = (key, data = {}) => game.i18n.format(translationKey("NativeService." + key), data);

export const directoryPanels = new Map([
  ["merchant", "Merchants"],
  ["banker", "Banks"],
  ["auctioneer", "Auctions"],
  ["workbench", "Workbenches"],
  ["enchanter", "Enchanters"],
  ["quartermaster", "GroupInventories"],
  ["appraiser", "Appraisers"],
  ["composter", "Composters"],
  ["pile", "Loot"],
  ["container", "Loot"],
  ["vault", "Vaults"],
]);

/** The trade directory groups by family. The GM's actor directory also shows the interface variant. */
export function serviceFamily(type) {
  return [
    "banker-qol",
    "auctioneer-qol",
    "workbench-qol",
    "enchanter-qol",
    "quartermaster-qol",
    "appraiser-qol",
    "composter-qol",
    "merchant-qol",
    "container-qol",
  ].includes(type)
    ? type.slice(0, -4)
    : type;
}

/** Other modules can own the unsuffixed station types. */
export function directoryPanel(type) {
  if (!["workbench", "enchanter", "quartermaster", "appraiser", "composter"].includes(type))
    return directoryPanels.get(serviceFamily(type));
}
