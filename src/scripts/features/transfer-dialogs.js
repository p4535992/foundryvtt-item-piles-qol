/** Localized dialogs for inventory actions. @module */
import { translationKey } from "../constants.js";
import { getSetting } from "../settings.js";

/** Format a transfer message in the current user's language. */
export function label(key, data = {}) {
  return game.i18n.format(translationKey(`Transfer.${key}`), data);
}

/** Show optional transfer status or a blocking error. */
export function notify(key, error = false) {
  if (error || getSetting("showNotifications")) ui.notifications[error ? "warn" : "info"](label(key));
}

/** Ask for a portion of the source stack. Closing the dialog cancels the move. */
export async function chooseQuantity(item, max) {
  if (max <= 1 || !getSetting("askQuantityOnMove")) return max;
  const caption = foundry.utils.escapeHTML(label("Quantity", { item: item.name }));
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { title: label("Move") },
    rejectClose: false,
    modal: true,
    content: `<label>${caption}<input type="number" name="quantity" min="1" max="${max}" step="1" value="${max}" required autofocus></label>`,
    ok: { label: label("Continue"), callback: (_event, button) => button.form.elements.quantity.valueAsNumber },
  });
  return value;
}

/** Present the actual source item and intended destination to the user granting consent. */
export function confirmTransfer(item, target, amount) {
  const block = document.createElement("section");
  const img = document.createElement("img");
  img.src = item.img;
  img.width = img.height = 48;
  img.alt = "";
  const summary = document.createElement("p");
  summary.textContent = label("Offer", {
    item: item.name,
    source: item.parent.name,
    target: target.name,
    quantity: amount,
  });
  block.append(img, summary);
  return foundry.applications.api.DialogV2.confirm({
    window: { title: label("Move") },
    content: block.outerHTML,
    modal: true,
    rejectClose: false,
    yes: { label: label("Accept") },
    no: { label: label("Decline"), default: true },
  });
}

/** Pick a destination actor from the visible choices for a sheet inventory item. */
export function chooseTarget(targets) {
  const select = document.createElement("select");
  select.name = "target";
  select.setAttribute("aria-label", label("Target"));
  for (const actor of targets) select.append(new Option(actor.name, actor.uuid));
  return foundry.applications.api.DialogV2.prompt({
    window: { title: label("GiveTo") },
    content: select.outerHTML,
    rejectClose: false,
    ok: { label: label("Continue"), callback: (_event, button) => button.form.elements.target.value },
  });
}
