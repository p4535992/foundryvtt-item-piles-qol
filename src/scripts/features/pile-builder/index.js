import { MODULE_ID, translationKey } from "../../constants.ts";
import { reportError } from "../../logger.ts";
import { enabled, registerSwitch } from "../feature-settings.js";

export function editableActor(actor) {
  return (
    game.user?.isGM &&
    actor?.documentName === "Actor" &&
    !!actor.id &&
    !actor.pack &&
    actor.isOwner &&
    (actor.isToken
      ? actor.token?.parent?.tokens.get(actor.token.id)?.actor === actor
      : game.actors.get(actor.id) === actor)
  );
}

const label = translationKey("Builder.Title");
const icon = "fa-solid fa-box-open";
function open(actor) {
  if (enabled("enablePileBuilder") && editableActor(actor))
    return import("./window.js")
      .then(({ openBuilder }) => openBuilder(actor))
      .catch((error) => reportError(game.i18n.localize(label), error));
}

export const pileBuilder = {
  registerSettings() {
    registerSwitch("enablePileBuilder");
    Hooks.on("getActorContextOptions", (app, options) => {
      if (!game.user?.isGM || app.collection !== game.actors) return;
      const actorFor = (row) => game.actors.get((row?.[0] ?? row)?.closest("[data-entry-id]")?.dataset.entryId);
      options.push({
        label,
        icon,
        visible: (row) => enabled("enablePileBuilder") && editableActor(actorFor(row)),
        onClick: (_event, row) => open(actorFor(row)),
      });
    });
  },
  activate() {
    Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
      if (enabled("enablePileBuilder") && editableActor(app.document))
        controls.push({ action: MODULE_ID + "-build-pile", label, icon, onClick: () => open(app.document) });
    });
  },
};
