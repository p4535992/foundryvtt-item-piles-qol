import { MODULE_ID, translationKey } from "../../constants.ts";
import { directoryEnabled, serviceEnabled } from "../common/feature-settings.js";
import { directoryPanel } from "../common/native-service.js";
import { allScenes, publishedFor, selectedScenes } from "../common/publication.js";
import { label, notify } from "./dialogs.js";

const flag = "availableOnAllScenes";

function eligible(actor) {
  if (!actor || game.actors.get(actor.id) !== actor || !game.itempiles?.API?.isValidItemPile(actor)) return false;
  const type = game.itempiles.API.getActorFlagData(actor).type;
  return serviceEnabled(type) && !!directoryPanel(type);
}

export function published(actor) {
  return publishedFor(actor) && eligible(actor);
}

/** Save both controls together. Toggling the override never clears the individual scene checkboxes. */
export async function editAvailability(actor) {
  const allowed = () => game.user.isGM && directoryEnabled() && eligible(actor);
  if (!allowed()) return;
  const before = selectedScenes(actor);
  const global = allScenes(actor);
  const scenes = Array.from(game.scenes).sort((a, b) => a.name.localeCompare(b.name));
  const escape = foundry.utils.escapeHTML;
  const rows = scenes.map(
    (scene) =>
      `<label><input type="checkbox" name="scenes" value="${escape(scene.id)}" ${before.includes(scene.id) ? "checked" : ""}>${escape(scene.name)}</label>`,
  );
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title: label("SceneAvailability") + " · " + actor.name },
    modal: true,
    rejectClose: false,
    content: `<section class="${MODULE_ID}-scene-availability">
      <label><input type="checkbox" name="allScenes" ${global ? "checked" : ""}><strong>${label("AllScenes")}</strong></label>
      <p>${label("SceneHint")}</p>
      <fieldset><legend>${label("SelectedScenes")}</legend>${rows.join("") || label("NoScenes")}</fieldset>
    </section>`,
    ok: {
      label: label("SaveScenes"),
      callback: (_event, button) => ({
        global: button.form.elements.allScenes.checked,
        ids: Array.from(button.form.querySelectorAll('input[name="scenes"]:checked'), (box) => box.value),
      }),
    },
  });
  if (!answer) return;
  if (!allowed() || allScenes(actor) !== global || JSON.stringify(selectedScenes(actor)) !== JSON.stringify(before))
    return notify("Changed", true);
  await actor.update({
    ["flags." + MODULE_ID + "." + flag]: answer.global,
    ["flags." + MODULE_ID + ".availableOnScenes"]: answer.ids.filter((id) => game.scenes.has(id)),
  });
}

/** Actor directory actions work even before the GM places a token on a scene. */
export function availabilityMenu(options, actorFor) {
  if (!game.user.isGM) return;
  options.push({
    label: translationKey("Transfer.SceneAvailability"),
    icon: "fa-solid fa-map",
    visible: (row) => directoryEnabled() && eligible(actorFor(row)),
    onClick: (_event, row) => editAvailability(actorFor(row)),
  });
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
