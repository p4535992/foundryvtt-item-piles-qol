/** Actor inventory transfers and their world preferences. @module */
import { MODULE_ID, translationKey } from "../../constants.ts";
import { registerTransferUI } from "./ui.js";
import { registerTransferSocket } from "./service.js";
import { refreshTradeButton, updateTradeButton } from "./trade-button.js";

export const transfers = {
  /** Register the feature switch and the existing world's transfer preferences at init. */
  registerSettings() {
    const defaults = {
      enableTransfers: true,
      hideStandardTradeButton: false,
      handleSheetDrops: true,
      bypassConfirmForOwnedActors: true,
      askQuantityOnMove: true,
      autoMergeStacks: true,
      enableGmLessTransfers: true,
      excludedItemTypes: "",
      showNotifications: true,
      showGiveTo: true,
    };
    for (const [key, value] of Object.entries(defaults)) {
      game.settings.register(MODULE_ID, key, {
        name: translationKey(`Settings.${key}.Name`),
        hint: translationKey(`Settings.${key}.Hint`),
        scope: "world",
        config: true,
        type: typeof value === "boolean" ? Boolean : String,
        default: value,
        ...(["enableTransfers", "hideStandardTradeButton"].includes(key) ? { onChange: refreshTradeButton } : {}),
      });
    }
  },
  /** Install contextual actions and the handlers for new and interrupted transfers. */
  activate(host) {
    // Recovery must remain reachable for offers accepted before the feature was turned off.
    registerTransferSocket();
    registerTransferUI(host.hooks?.ITEM);
    Hooks.on("renderPlayers", updateTradeButton);
    refreshTradeButton();
  },
};
