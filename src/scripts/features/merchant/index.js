import { registerServiceControls, serviceLabel } from "../pile-windows/native-controls.js";

async function editPrices(actor, stillActive) {
  const api = game.itempiles.API;
  const data = api.getActorFlagData(actor);
  const fields = ["buyPriceModifier", "sellPriceModifier"];
  const escape = foundry.utils.escapeHTML;
  const changes = await foundry.applications.api.DialogV2.prompt({
    window: { title: serviceLabel("PriceTitle", { name: actor.name }) },
    modal: true,
    rejectClose: false,
    content: fields
      .map(
        (key) =>
          `<div class="form-group"><label for="qol-${key}">${escape(serviceLabel(key))}</label><div class="form-fields"><input id="qol-${key}" type="number" name="${key}" value="${Number((data[key] * 100).toPrecision(15))}" min="0" step="any" required></div></div>`,
      )
      .join(""),
    ok: {
      label: serviceLabel("Save"),
      callback: (_event, button) => {
        const patch = {};
        for (const key of fields) {
          const input = button.form.elements[key];
          const value = input.valueAsNumber;
          if (!Number.isFinite(value) || value < 0) throw new Error(serviceLabel("InvalidPrice"));
          if (value !== Number(input.defaultValue)) patch[key] = value / 100;
        }
        return patch;
      },
    },
  });
  if (changes && Object.keys(changes).length && stillActive()) await api.updateItemPile(actor, changes);
}

export const merchant = {
  activate() {
    registerServiceControls({
      kind: "merchant",
      windowPrefix: "item-pile-merchant-",
      actorFor: (app) => app.merchant,
      action: "Prices",
      edit: editPrices,
    });
  },
};
