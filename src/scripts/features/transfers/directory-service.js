import { notify } from "./dialogs.js";
import { serviceEnabled } from "../common/feature-settings.js";
import { allow, authorizeAction } from "../closing-time/runtime/access.js";
import { renderDirectoryInterface } from "../pile-windows/open.js";

/** Open a service with the directory's source, including Item Piles' checks for a local token interaction. */
export async function openDirectoryService(doc, source) {
  const api = game.itempiles.API;
  const local = doc.documentName === "Token";
  const service = local ? doc.actor : doc;
  const data = api.getActorFlagData(doc);
  if (!serviceEnabled(data.type)) return notify("Unavailable", true);
  const action = data.type === "banker-qol" && !source && !game.user.character ? "manage" : "visit";
  if (!(await authorizeAction(doc, action)) || !allow(doc, action)) return;
  if (api.isItemPileLootable(doc) && !game.user.isGM && !game.users.activeGM) return notify("LootGM", true);
  if (data.type === "container") {
    if (data.locked && !game.user.isGM) {
      await api.rattleItemPile(doc, source);
      return notify("LockedContainer", true);
    }
    if (data.closed) {
      await api.openItemPile(doc, source);
      if (api.isItemPileClosed(doc)) return;
    }
  }
  if (!allow(doc, action) || (local && Hooks.call(game.itempiles.hooks.PILE.PRE_CLICK, doc, source) === false)) return;

  // The standalone teller always charges the assigned character. Existing single-vault accounts
  // can be visited directly with the chosen inventory through the same Item Piles vault interface.
  if (
    data.type === "banker" &&
    game.modules.get("item_piles_bankers")?.active &&
    source &&
    source.uuid !== game.user.character?.uuid &&
    (game.user.character || !game.user.isGM)
  ) {
    const accounts = game.actors.filter((actor) => {
      const link = actor.flags.item_piles_bankers;
      return link?.bankerActorId === service.id && link.vaultUserId === game.user.id && api.isItemPileVault(actor);
    });
    if ((data.maxVaults ?? 1) === 1 && accounts.length === 1)
      return api.renderItemPileInterface(accounts[0], { inspectingTarget: source });
    return notify("OfficialBankSource", true);
  }
  if (data.type === "auctioneer" && game.modules.get("item_piles_auctioneer")?.active && source) {
    const houseSource =
      game.user.getFlag("item_piles_auctioneer", "user-auctioneer")?.[service.id] ?? game.user.character?.uuid;
    if (source.uuid !== houseSource) return notify("OfficialAuctionSource", true);
  }

  // The public render API marks inventories as remote. A chest on this scene must retain its Close Lid action.
  const hook = game.itempiles.hooks.PRE_OPEN_INTERFACE;
  const opened =
    local &&
    data.type === "container" &&
    Hooks.on(hook, (actor, recipient, options) => {
      if (actor !== service || recipient?.uuid !== source?.uuid) return;
      options.remote = false;
      Hooks.off(hook, opened);
    });
  try {
    return await renderDirectoryInterface(doc, source);
  } finally {
    if (opened) Hooks.off(hook, opened);
  }
}
