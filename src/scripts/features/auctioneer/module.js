import CONSTANTS, { getAuctioneerSettings } from "./constants.js";
import { registerServiceWindow, registerSwitch } from "../common/feature-settings.js";
import { allow } from "../closing-time/runtime/access.js";
import * as lib from "./lib.js";
import { registerOffers } from "./offers.js";
import { historyReaders } from "../common/audit.js";
import { auctionHistory } from "./history.js";
import { reportError } from "../../logger.ts";
import { directoryVisitor, openPileWindow } from "../pile-windows/open.js";

function auctioneerRendered(itemPile) {
  const auctioneer = itemPile?.actor ?? itemPile;
  if (allow(auctioneer)) openPileWindow("Auctioneer", { auctioneer, playerActor: directoryVisitor(auctioneer) });
  return false;
}

export const auctioneer = {
  registerSettings() {
    registerSwitch("enableAuctioneer", { requiresReload: true });
  },
  async activate(host) {
    if (!registerServiceWindow(host, CONSTANTS.AUCTIONEER, auctioneerRendered)) return;
    registerOffers();
    historyReaders.set(CONSTANTS.AUCTIONEER, auctionHistory);
    await host.API.registerItemPileType(CONSTANTS.AUCTIONEER, "Auctioneer QoL", getAuctioneerSettings());
    if (lib.isResponsibleGM())
      await lib.migrateData().catch((error) => reportError("Archiving completed auctions", error));
  },
};
