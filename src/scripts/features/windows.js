import "./bankers/styles/styles.scss";
import "./auctioneer/styles/styles.scss";
// Entry point for the Svelte 4 compiler. Foundry loads these windows on first use.
import TellerShell from "./bankers/applications/bank-teller/bank-teller-shell.svelte";
import ManagementShell from "./bankers/applications/bank-management/bank-management-shell.svelte";
import AuctioneerShell from "./auctioneer/applications/auctioneer/auctioneer-shell.svelte";
import { PileWindowV2 } from "./pile-windows/application-v2.js";
import auctionConstants from "./auctioneer/constants.js";

const windows = {
  BankTellerApp: {
    Shell: TellerShell,
    id: "bank-teller-qol",
    css: "item-piles-bankers-qol",
    position: { width: 450, height: "auto" },
    resizable: false,
    controls: false,
  },
  BankManagementApp: {
    Shell: ManagementShell,
    id: "bank-management-qol",
    css: "item-piles-bankers-qol",
    position: { width: 900, height: 500 },
    resizable: true,
    controls: true,
  },
  Auctioneer: {
    Shell: AuctioneerShell,
    id: "auctioneer-qol",
    css: "item-piles-auctioneer-qol",
    position: { width: 1000, height: auctionConstants.AUCTION_UI_HEIGHT },
    resizable: false,
    controls: true,
  },
};

export function showPileWindow(name, options) {
  return PileWindowV2.show(windows[name], options);
}
