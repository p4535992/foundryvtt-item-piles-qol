import { MODULE_ID } from "../../constants.ts";
import CONSTANTS, { getVaultLink } from "./constants.js";
import { getVaultFolderPath } from "./lib.js";
import { serviceAllowed } from "../common/service-access.js";

import { registerGMRequest, requestGM, serialQueue } from "../common/gm-requests.js";
import { purchaseVault } from "./purchase.js";

export default class BankerSocket {
  static folderQueue = serialQueue();

  static HANDLERS = {
    PURCHASE: `${MODULE_ID}.bankers.purchase`,
    RENAME_VAULT: `${MODULE_ID}.bankers.renameVault`,
    GET_VAULT_FOLDER: `${MODULE_ID}.bankers.getVaultFolder`,
  };

  static BINDINGS = {
    [this.HANDLERS.PURCHASE]: (data, { user }) =>
      purchaseVault(data, user, () => BankerSocket.BINDINGS[BankerSocket.HANDLERS.GET_VAULT_FOLDER](data, { user })),
    [this.HANDLERS.RENAME_VAULT]: async ({ vaultActorUuid, newName }, { user }) => {
      const vaultActor = await fromUuid(vaultActorUuid);
      const { bankerActorId, vaultUserId: ownerId } = getVaultLink(vaultActor) ?? {};
      const bankUuid = getVaultLink(vaultActor)?.bankerUuid;
      const bank = bankUuid ? fromUuidSync(bankUuid) : game.actors.get(bankerActorId);
      if (
        !user ||
        !ownerId ||
        (!user.isGM && ownerId !== user.id) ||
        vaultActor?.documentName !== "Actor" ||
        vaultActor.getFlag("item-piles", "data")?.type !== "vault" ||
        bank?.getFlag("item-piles", "data")?.type !== CONSTANTS.BANKER ||
        typeof newName !== "string" ||
        !newName.trim()
      ) {
        throw new Error("Cannot rename this vault.");
      }
      if (!serviceAllowed(bank, CONSTANTS.BANKER, user)) throw new Error("Cannot rename this vault.");
      await vaultActor.update({ name: newName });
      return newName;
    },
    [this.HANDLERS.GET_VAULT_FOLDER]: async ({ bankerActorUuid }, { user }) => {
      const banker = await fromUuid(bankerActorUuid);
      if (
        !user ||
        banker?.documentName !== "Actor" ||
        banker.getFlag("item-piles", "data")?.type !== CONSTANTS.BANKER
      ) {
        throw new Error("Cannot resolve a vault folder for this banker.");
      }
      const check = () => {
        if (
          !serviceAllowed(banker, CONSTANTS.BANKER, user) ||
          game.users.activeGM?.id !== game.user.id ||
          game.users.get(user.id) !== user ||
          user.active === false ||
          banker.getFlag("item-piles", "data")?.type !== CONSTANTS.BANKER
        )
          throw new Error("Cannot resolve a vault folder for this banker.");
      };
      check();
      const folder = await BankerSocket.folderQueue(() => {
        check();
        return BankerSocket._getOrCreateFolderPath(getVaultFolderPath(banker, user), "Actor", check);
      });
      return folder?.id ?? null;
    },
  };

  static FUNCTIONS = {
    RENAME_VAULT: (vaultActor, newName) => {
      return requestGM(BankerSocket.HANDLERS.RENAME_VAULT, {
        vaultActorUuid: vaultActor.uuid,
        newName,
      });
    },
  };

  /**
   * Walk the folder path from the root, matching folders by name, type and parent, and create the missing ones.
   * Item Piles' own folder creation looks folders up by name only, which reuses unrelated folders (for example a
   * root folder named after the player) instead of the configured folder path.
   * @param {string[]} folderNames
   * @param {string} [type="Actor"]
   * @returns {Promise<Folder|null>}
   */
  static async _getOrCreateFolderPath(folderNames, type = "Actor", check = () => {}) {
    let parent = null;
    for (const name of folderNames) {
      const parentId = parent?.id ?? null;
      let folder = game.folders.find((folder) => {
        const folderParentId = typeof folder.folder === "string" ? folder.folder : (folder.folder?.id ?? null);
        return folder.type === type && folder.name === name && folderParentId === parentId;
      });
      if (!folder) {
        const folderData = { name, type, sorting: "a" };
        if (parentId) folderData.folder = parentId;
        check();
        folder = await Folder.create(folderData);
      }
      parent = folder;
    }
    return parent;
  }

  static initialize() {
    for (const [handler, callback] of Object.entries(this.BINDINGS)) registerGMRequest(handler, callback);
  }
}
