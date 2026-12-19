import { registerServiceControls, serviceLabel } from "../pile-windows/native-controls.js";

const stateOf = (data) => (data.locked ? "locked" : data.closed ? "closed" : "open");

async function editAccess(actor, stillActive) {
  const api = game.itempiles.API;
  const before = stateOf(api.getActorFlagData(actor));
  const escape = foundry.utils.escapeHTML;
  const state = await foundry.applications.api.DialogV2.prompt({
    window: { title: serviceLabel("AccessTitle", { name: actor.name }) },
    modal: true,
    rejectClose: false,
    content:
      `<fieldset><legend>${escape(serviceLabel("ContainerState"))}</legend>` +
      ["open", "closed", "locked"]
        .map(
          (s) =>
            `<label class="checkbox"><input type="radio" name="access" value="${s}" ${s === before ? "checked" : ""}>${escape(serviceLabel(s))}</label>`,
        )
        .join("") +
      "</fieldset>",
    ok: { label: serviceLabel("Save"), callback: (_event, button) => button.form.elements.access.value },
  });
  if (!state || state === before || !stillActive()) return;
  const current = stateOf(api.getActorFlagData(actor));
  if (current === state) return;
  if (state === "locked") await api.lockItemPile(actor);
  else if (state === "open") await api.openItemPile(actor);
  else if (current === "locked") await api.unlockItemPile(actor);
  else await api.closeItemPile(actor);
}

export const container = {
  activate() {
    registerServiceControls({
      kind: "container",
      windowPrefix: "item-pile-inventory-",
      actorFor: (app) => app.actor,
      action: "Access",
      edit: editAccess,
    });
  },
};
