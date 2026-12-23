import { MODULE_ID, translationKey } from "../../constants.ts";
import { directoryEnabled, serviceEnabled } from "../common/feature-settings.js";
import { directoryPanels, serviceFamily } from "../common/native-service.js";

const flag = "availableOnAllScenes";

function eligible(actor) {
  if (!actor || game.actors.get(actor.id) !== actor || !game.itempiles?.API?.isValidItemPile(actor)) return false;
  const type = game.itempiles.API.getActorFlagData(actor).type;
  return serviceEnabled(type) && directoryPanels.has(serviceFamily(type));
}

export function published(actor) {
  return actor?.getFlag(MODULE_ID, flag) === true && eligible(actor);
}

/** Actor directory actions work even before the GM places a token on a scene. */
export function availabilityMenu(options, actorFor) {
  if (!game.user.isGM) return;
  for (const [enable, key] of [
    [true, "PublishPlace"],
    [false, "UnpublishPlace"],
  ]) {
    options.push({
      label: translationKey("Transfer." + key),
      icon: enable ? "fa-solid fa-globe" : "fa-solid fa-map-location-dot",
      visible: (row) => {
        const actor = actorFor(row);
        return directoryEnabled() && eligible(actor) && (actor.getFlag(MODULE_ID, flag) === true) !== enable;
      },
      onClick: (_event, row) => {
        const actor = actorFor(row);
        if (!game.user.isGM || !directoryEnabled() || !eligible(actor)) return;
        return enable ? actor.setFlag(MODULE_ID, flag, true) : actor.unsetFlag(MODULE_ID, flag);
      },
    });
  }
}
