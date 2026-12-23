import CONSTANTS from "./constants.js";
import { registerServiceWindow, registerSwitch, serviceEnabled } from "../common/feature-settings.js";
import { allow } from "../closing-time/runtime/access.js";
import * as lib from "./lib.js";
import BankerSocket from "./sockets.js";
import { directoryVisitor, openPileWindow } from "../pile-windows/open.js";

function bankTellerRendered(itemPile) {
  const bankerActor = itemPile?.actor ?? itemPile;

  const flags = bankerActor.getFlag("item-piles", "data");

  const playerActor = directoryVisitor(bankerActor) ?? game.user.character;
  if (!allow(bankerActor, playerActor ? "visit" : "manage")) return false;
  if (!playerActor) {
    if (game.user.isGM) {
      openPileWindow("BankManagementApp", { bankerActor });
      return false;
    }

    ui.notifications.error(
      "You must assign a character to your account, please go to the player configuration and select a character.",
    );
    setTimeout(() => {
      new foundry.applications.sheets.UserConfig({ document: game.user }).render({ force: true });
    }, 100);
    return false;
  }

  const maxVaults = flags?.maxVaults ?? 1;

  const vaults = lib.getVaults({ userId: game.user.id, bankerActor });
  if (maxVaults === 1 && vaults.length === 1) {
    game.itempiles.API.renderItemPileInterface(vaults[0], { inspectingTarget: playerActor });
  } else {
    openPileWindow("BankTellerApp", { bankerActor, playerActor });
  }

  return false;
}

export const bankers = {
  registerSettings() {
    registerSwitch("enableBankers", { requiresReload: true });
  },
  activate(host) {
    if (!registerServiceWindow(host, CONSTANTS.BANKER, bankTellerRendered)) return;
    BankerSocket.initialize();
    Hooks.on(host.hooks.PILE.PRE_RIGHT_CLICK_ITEM, (...args) => {
      if (serviceEnabled(CONSTANTS.BANKER)) return lib.vaultItemRightClicked(...args);
    });
    return host.API.registerItemPileType(CONSTANTS.BANKER, "Banker QoL", {
      maxVaults: {
        title: "Max Vaults",
        label: "This is how many vaults a single user can have with this bank",
        type: Number,
        value: 1,
      },
      vaultCostFormula: {
        title: "Vault Cost Formula",
        label:
          'This is how much each vault costs in the primary currency - the formula can contain "@vaults", which is how many vaults the user has',
        type: String,
        value: CONSTANTS.DEFAULT_VAULT_COST_FORMULA,
      },
      folderName: {
        title: "Bank Base Folder Name",
        label: "This controls what the root folder of new bank vaults bought by players will be called.",
        type: String,
        value: CONSTANTS.DEFAULT_FOLDER_NAME,
      },
      defaultImage: {
        title: "Default Bank Vault Image",
        label: "This controls what any new bank vault actor image will be.",
        type: String,
        value: "icons/svg/item-bag.svg",
      },
      bankerColumns: {
        title: "Number Of Columns",
        label: "This is how many columns vaults created by this bank will have",
        type: Number,
        value: CONSTANTS.VAULT_DEFAULTS.cols,
      },
      bankerRows: {
        title: "Number Of Rows",
        label: "This is how many rows vaults created by this bank will have",
        type: Number,
        value: CONSTANTS.VAULT_DEFAULTS.rows,
      },
      bankerEnabledCols: {
        title: "Number Of Enabled Columns",
        label: "This is how many enabled columns vaults created by this bank will have",
        type: Number,
        value: CONSTANTS.VAULT_DEFAULTS.baseExpansionCols,
      },
      bankerEnabledRows: {
        title: "Number Of Rows",
        label: "This is how many enabled rows vaults created by this bank will have",
        type: Number,
        value: CONSTANTS.VAULT_DEFAULTS.baseExpansionRows,
      },
    });
  },
};
