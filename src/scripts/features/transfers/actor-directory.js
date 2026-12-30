import { allScenes, selectedScenes } from "../common/publication.js";
import { MODULE_ID, MODULE_TITLE } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { reportError } from "../../logger.ts";
import { label } from "./dialogs.js";
import { availabilityMenu } from "./directory-availability.js";
import { serviceFamily } from "../common/native-service.js";
import { variant as serviceVariant } from "../common/service-board/variant.js";
import { directoryEnabled, serviceEnabled } from "../common/feature-settings.js";

const icons = new Map([
  ["pile", "fa-coins"],
  ["container", "fa-box"],
  ["merchant", "fa-store"],
  ["vault", "fa-vault"],
  ["banker", "fa-building-columns"],
  ["auctioneer", "fa-gavel"],
  ["workbench", "fa-hammer"],
  ["enchanter", "fa-wand-magic-sparkles"],
  ["quartermaster", "fa-boxes-stacked"],
  ["composter", "fa-recycle"],
  ["appraiser", "fa-magnifying-glass"],
]);

/** Keep the native conditions and player chooser. Foundry caches the options, so test the preference at menu open. */
export function actorDirectoryMenu(app, options) {
  if (app.collection !== game.actors) return;
  const actorFor = (row) => {
    const data = (row?.[0] ?? row)?.closest?.("[data-entry-id], [data-document-id]")?.dataset;
    return data && app.collection.get(data.entryId ?? data.documentId);
  };
  const replace = () => directoryEnabled() && getSetting("hideStandardTradeButton");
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

/** Show the GM each pile's family, interface and availability beside its actor name. */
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
  if (!directoryEnabled() || !actor || !game.itempiles.API.isValidItemPile(actor)) {
    badge?.remove();
    return;
  }
  const variant = serviceVariant(actor, game.itempiles.API.getActorFlagData(actor).type);
  if (!serviceEnabled(variant)) return badge?.remove();
  const family = serviceFamily(variant);
  const isQoL = family !== variant;
  let name;
  if (isQoL || family === "banker" || family === "auctioneer") name = label("PileTypes." + variant);
  else {
    const key = "ITEM-PILES.Types." + family;
    const translated = game.i18n.localize(key);
    name = translated === key ? family : translated;
  }
  const global = allScenes(actor);
  const selected = selectedScenes(actor).length > 0;
  if (!badge) {
    badge = document.createElement("i");
    badge.setAttribute("role", "img");
    row.querySelector(".entry-name")?.after(badge);
  }
  badge.className = badgeClass + " fa-solid " + (icons.get(family) ?? "fa-cubes");
  badge.dataset.variant = isQoL ? "qol" : "standard";
  badge.dataset.scope = global ? "global" : selected ? "selected" : "scene";
  badge.title = label("PileBadge", {
    type: name,
    scope: label(global ? "AllScenes" : selected ? "SelectedScenes" : "SceneTokensOnly"),
  });
  badge.setAttribute("aria-label", badge.title);
}
