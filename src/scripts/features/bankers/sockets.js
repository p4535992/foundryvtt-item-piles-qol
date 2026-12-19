import { MODULE_ID } from "../../constants.ts";
import CONSTANTS from "./constants.js";
import { getVaultFolderPath } from "./lib.js";

export default class BankerSocket {
  static folderQueue = Promise.resolve();

  static HANDLERS = {
    RENAME_VAULT: `${MODULE_ID}.bankers.renameVault`,
    GET_VAULT_FOLDER: `${MODULE_ID}.bankers.getVaultFolder`,
  };

  static BINDINGS = {
    [this.HANDLERS.RENAME_VAULT]: async ({ vaultActorUuid, newName }, { user }) => {
      const vaultActor = await fromUuid(vaultActorUuid);
      const ownerId = vaultActor?.flags?.[CONSTANTS.MODULE_NAME]?.vaultUserId;
      const bank = game.actors.get(vaultActor?.flags?.[CONSTANTS.MODULE_NAME]?.bankerActorId);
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
      const path = getVaultFolderPath(banker, user);
      const pending = BankerSocket.folderQueue.then(() => BankerSocket._getOrCreateFolderPath(path));
      BankerSocket.folderQueue = pending.then(
        () => {},
        () => {},
      );
      const folder = await pending;
      return folder?.id ?? null;
    },
  };

  static FUNCTIONS = {
    RENAME_VAULT: (vaultActor, newName) => {
      return BankerSocket._executeAsGM(BankerSocket.HANDLERS.RENAME_VAULT, {
        vaultActorUuid: vaultActor.uuid,
        newName,
      });
    },
    GET_VAULT_FOLDER: (bankerActorUuid) => {
      return BankerSocket._executeAsGM(BankerSocket.HANDLERS.GET_VAULT_FOLDER, { bankerActorUuid });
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
  static async _getOrCreateFolderPath(folderNames, type = "Actor") {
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
        folder = await Folder.create(folderData);
      }
      parent = folder;
    }
    return parent;
  }

  static _executeAsGM(handler, queryData) {
    const gm = game.users.activeGM;
    if (!gm) {
      return Promise.reject(new Error(`No active GM available to handle ${handler}`));
    }
    if (gm === game.user) {
      return CONFIG.queries[handler](queryData, { user: game.user });
    }
    return gm.query(handler, queryData);
  }

  static initialize() {
    for (const [handler, callback] of Object.entries(this.BINDINGS)) {
      CONFIG.queries[handler] = (data, { user }) => {
        if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) throw new Error("An active GM is required.");
        const sender = game.users.get(typeof user === "string" ? user : user?.id);
        return callback(data, { user: sender });
      };
    }
  }
}
