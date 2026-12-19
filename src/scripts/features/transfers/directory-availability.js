import { MODULE_ID, translationKey } from "../../constants.ts";
import { getSetting } from "../../settings.ts";

const publicTypes = new Set(["merchant", "banker", "banker-qol", "auctioneer", "auctioneer-qol"]);
const flag = "availableOnAllScenes";

function eligible(actor) {
  return (
    actor &&
    game.actors.get(actor.id) === actor &&
    game.itempiles?.API?.isValidItemPile(actor) &&
    publicTypes.has(game.itempiles.API.getActorFlagData(actor).type)
  );
}

export function published(actor) {
  return actor?.getFlag(MODULE_ID, flag) === true && eligible(actor);
}

/** Actor directory actions work even before the GM places a token on a scene. */
export function availabilityMenu(app, options) {
  if (!game.user.isGM || app.collection !== game.actors) return;
  const actorFor = (row) => app.collection.get(row.closest("[data-entry-id]").dataset.entryId);
  for (const [enable, key] of [
    [true, "PublishPlace"],
    [false, "UnpublishPlace"],
  ]) {
    options.push({
      label: translationKey("Transfer." + key),
      icon: enable ? "fa-solid fa-globe" : "fa-solid fa-map-location-dot",
      visible: (row) => {
        const actor = actorFor(row);
        return getSetting("enableTransfers") && eligible(actor) && (actor.getFlag(MODULE_ID, flag) === true) !== enable;
      },
      onClick: (_event, row) => {
        const actor = actorFor(row);
        if (!game.user.isGM || !getSetting("enableTransfers") || !eligible(actor)) return;
        return enable ? actor.setFlag(MODULE_ID, flag, true) : actor.unsetFlag(MODULE_ID, flag);
      },
    });
  }
}
