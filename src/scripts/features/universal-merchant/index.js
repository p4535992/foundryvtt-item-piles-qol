import { translationKey } from "../../constants.ts";
import { reportError } from "../../logger.ts";
import { enabled, registerSwitch } from "../common/feature-settings.js";
import { editableActor } from "../common/documents.js";

export const universalMerchantEnabled = () => game.user?.isGM && enabled("enableUniversalMerchant");
const label = translationKey("UniversalMerchant.Title");

export function openUniversalMerchant(actor) {
  if (!universalMerchantEnabled() || !editableActor(actor)) return;
  return import("./window.js")
    .then(({ open }) => open(actor))
    .catch((error) => reportError(game.i18n.localize(label), error));
}

export const universalMerchant = {
  registerSettings() {
    registerSwitch("enableUniversalMerchant", {
      onChange: () => {
        if (universalMerchantEnabled()) return;
        for (const app of foundry.applications.instances.values())
          if (app.id?.startsWith("universal-merchant-qol-")) void app.close();
      },
    });
    Hooks.on("getActorContextOptions", (app, options) => {
      if (!game.user?.isGM || app.collection !== game.actors) return;
      const actorFor = (row) => game.actors.get((row?.[0] ?? row)?.closest("[data-entry-id]")?.dataset.entryId);
      options.push({
        label,
        icon: "fa-solid fa-store",
        visible: (row) => universalMerchantEnabled() && editableActor(actorFor(row)),
        onClick: (_event, row) => openUniversalMerchant(actorFor(row)),
      });
    });
  },
};
