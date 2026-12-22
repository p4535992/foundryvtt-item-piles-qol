import CONSTANTS, { getAuctioneerSettings } from "./constants.js";
import { allow } from "../closing-time/runtime/access.js";
import * as lib from "./lib.js";
import { reportError } from "../../logger.ts";
import { directoryVisitor, openPileWindow } from "../pile-windows/open.js";

function auctioneerRendered(itemPile) {
  const auctioneer = itemPile?.actor ?? itemPile;
  if (auctioneer.getFlag("item-piles", "data")?.type !== CONSTANTS.AUCTIONEER) return;
  if (allow(auctioneer)) openPileWindow("Auctioneer", { auctioneer, playerActor: directoryVisitor(auctioneer) });
  return false;
}

export const auctioneer = {
  async activate(host) {
    await host.API.registerItemPileType(CONSTANTS.AUCTIONEER, "Auctioneer QoL", getAuctioneerSettings());
    Hooks.on(host.hooks.PRE_RENDER_INTERFACE, auctioneerRendered);
    if (lib.isResponsibleGM())
      await lib.migrateData().catch((error) => reportError("Archiving completed auctions", error));
  },
};
