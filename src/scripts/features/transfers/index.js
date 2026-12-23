/** Actor inventory transfers and their world preferences. @module */
import { MODULE_ID, translationKey } from "../../constants.ts";
import { registerTransferUI } from "./ui.js";
import { registerTransferSocket } from "./service.js";
import { refreshTradeButton, updateTradeButton } from "./trade-button.js";
import { actorDirectoryMenu, refreshActorBadge, renderPileBadges } from "./actor-directory.js";
import { registerSwitch } from "../common/feature-settings.js";

function refreshDirectoryControls() {
  refreshTradeButton();
  for (const app of [globalThis.ui?.actors, globalThis.ui?.actors?.popout]) {
    if (app?.rendered) renderPileBadges(app, app.element);
  }
}

export const transfers = {
  /** Register the feature switch and the existing world's transfer preferences at init. */
  registerSettings() {
    registerSwitch("enableTradeDirectory", { onChange: refreshDirectoryControls });
    game.settings.register(MODULE_ID, "sceneInteractionRange", {
      name: translationKey("Settings.sceneInteractionRange.Name"),
      hint: translationKey("Settings.sceneInteractionRange.Hint"),
      scope: "world",
      config: true,
      type: String,
      choices: {
        "item-piles": "Item Piles",
        "arms-reach": "Item Piles + Arms Reach",
        off: translationKey("Settings.sceneInteractionRange.Off"),
      },
      default: "item-piles",
    });
    const defaults = {
      enableTransfers: true,
      hideStandardTradeButton: true,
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
        ...(["enableTransfers", "hideStandardTradeButton"].includes(key) ? { onChange: refreshDirectoryControls } : {}),
      });
    }
    // Foundry builds the Actors directory menu before ready. Its entries evaluate visibility when opened.
    Hooks.on("getActorContextOptions", actorDirectoryMenu);
    Hooks.on("renderActorDirectory", renderPileBadges);
  },
  /** Install contextual actions and the handlers for new and interrupted transfers. */
  activate(host) {
    // Recovery must remain reachable for offers accepted before the feature was turned off.
    registerTransferSocket();
    registerTransferUI(host.hooks?.ITEM);
    Hooks.on("renderPlayers", updateTradeButton);
    Hooks.on("updateActor", refreshActorBadge);
    refreshTradeButton();
    if (globalThis.ui?.actors?.rendered) renderPileBadges(ui.actors, ui.actors.element);
  },
};
