import { MODULE_ID, MODULE_TITLE } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { reportError } from "../../logger.ts";
import { label } from "./dialogs.js";
import { availabilityMenu, published } from "./directory-availability.js";
import { serviceInterface } from "../pile-windows/native-service.js";

const icons = new Map([
  ["pile", "fa-coins"],
  ["container", "fa-box"],
  ["merchant", "fa-store"],
  ["vault", "fa-vault"],
  ["banker", "fa-building-columns"],
  ["banker-qol", "fa-building-columns"],
  ["auctioneer", "fa-gavel"],
  ["auctioneer-qol", "fa-gavel"],
]);

/** Keep the native conditions and player chooser. Foundry caches the options, so test the preference at menu open. */
export function actorDirectoryMenu(app, options) {
  if (app.collection !== game.actors) return;
  const actorFor = (row) => {
    const data = (row?.[0] ?? row)?.closest?.("[data-entry-id], [data-document-id]")?.dataset;
    return data && app.collection.get(data.entryId ?? data.documentId);
  };
  const replace = () => getSetting("enableTransfers") && getSetting("hideStandardTradeButton");
  for (const action of ["ShowToPlayers", "RequestTrade"]) {
    const text = game.i18n.localize("ITEM-PILES.ContextMenu." + action);
    const native = options.find((option) => (option.label ?? option.name) === "Item Piles: " + text);
    if (!native) continue;
    // Item Piles 3.4 still supplies legacy ContextMenu entries. Preserve the argument convention of each entry.
    const legacy = !native.label;
    const condition = legacy ? "condition" : "visible";
    const original = native[condition];
    const allowed = (...args) => (typeof original === "function" ? original.apply(native, args) : original !== false);
    const qol = {
      ...native,
      [legacy ? "name" : "label"]: MODULE_TITLE + ": " + text,
      [condition]: (...args) => replace() && allowed(...args),
    };
    if (action === "RequestTrade") {
      const request = (row) =>
        import("./trade-directory.js")
          .then(({ openTradeDirectory }) => openTradeDirectory(actorFor(row)))
          .catch((error) => reportError(label("RequestTradeQoL"), error));
      if (legacy) qol.callback = request;
      else qol.onClick = (_event, row) => request(row);
    }
    native[condition] = (...args) => !replace() && allowed(...args);
    options.push(qol);
  }
  availabilityMenu(options, actorFor);
}

/** Decorate world Actors only. Native and QoL bank/auction types use the same symbol. */
export function renderPileBadges(app, html) {
  if (!game.user.isGM || app.collection !== game.actors || !game.itempiles?.API?.isValidItemPile) return;
  for (const row of html.querySelectorAll(".directory-item.actor[data-entry-id]")) {
    updateBadge(row, app.collection.get(row.dataset.entryId));
  }
}

// Foundry does not render the directory when only an Actor flag changes.
export function refreshActorBadge(actor, changes) {
  if (!game.user.isGM || game.actors.get(actor.id) !== actor || !(changes.flags || changes.prototypeToken)) return;
  for (const app of [ui.actors, ui.actors?.popout]) {
    const row = app?.element?.querySelector(`.directory-item.actor[data-entry-id="${CSS.escape(actor.id)}"]`);
    if (row) updateBadge(row, actor);
  }
}

function updateBadge(row, actor) {
  const badgeClass = MODULE_ID + "-pile-badge";
  let badge = row.querySelector("." + badgeClass);
  if (!actor || !game.itempiles.API.isValidItemPile(actor)) {
    badge?.remove();
    return;
  }
  const data = game.itempiles.API.getActorFlagData(actor);
  const type = data.type;
  const variant = serviceInterface(actor, data);
  const key = "ITEM-PILES.Types." + type;
  const registered = game.i18n.localize(key);
  const name =
    variant !== type
      ? game.i18n.localize(MODULE_ID + ".NativeService." + type)
      : ["banker", "banker-qol", "auctioneer", "auctioneer-qol"].includes(type)
        ? label("PileTypes." + type)
        : registered === key
          ? type
          : registered;
  const global = published(actor);
  if (!badge) {
    badge = document.createElement("i");
    badge.setAttribute("role", "img");
    row.querySelector(".entry-name")?.after(badge);
  }
  badge.className = badgeClass + " fa-solid " + (icons.get(type) ?? "fa-cubes");
  badge.dataset.scope = global ? "global" : "scene";
  badge.title = label("PileBadge", { type: name, scope: label(global ? "AllScenes" : "SceneTokensOnly") });
  badge.setAttribute("aria-label", badge.title);
}
