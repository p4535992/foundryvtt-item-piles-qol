/** Review an owned inventory and move selected quantities to one destination. @module */
import { renderDialogContent } from "../../applications/dialog-content.js";
import { getSetting } from "../../settings.js";
import { quantity, resolveDocument, selectableItems } from "./inventory.js";
import { label, notify } from "./dialogs.js";
import { moveOwnedSelection } from "./service.js";

const openSources = new Set();

function destinations(source) {
  const tokens = globalThis.canvas?.tokens?.placeables ?? [];
  const choices = new Map();
  for (const actor of [...game.actors, ...tokens.filter((token) => token.visible).map((token) => token.actor)]) {
    if (actor?.isOwner && actor.uuid !== source.uuid && !actor.pack && !game.itempiles.API.isValidItemPile(actor))
      choices.set(actor.uuid, { uuid: actor.uuid, name: actor.token?.name ?? actor.name });
  }
  return Array.from(choices.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function bindSelection(_event, dialog) {
  const form = dialog.element.querySelector("[data-transfer-selection]").closest("form");
  const submit = form.querySelector('button[data-action="ok"]') ?? form.querySelector('button[type="submit"]');
  const update = () => {
    for (const check of form.querySelectorAll('input[name="item"]')) {
      check.closest("tr").querySelector('input[type="number"]').disabled = !check.checked;
    }
    if (submit) submit.disabled = !form.querySelector('input[name="item"]:checked');
  };
  form.addEventListener("change", update);
  update();
}

function readSelection(_event, button) {
  const form = button.form;
  const entries = Array.from(form.querySelectorAll('input[name="item"]:checked'), (check) => ({
    _id: check.value,
    quantity: check.closest("tr").querySelector('input[type="number"]').valueAsNumber,
  }));
  return { target: form.elements.target.value, entries };
}

/** Open one review per source actor and re-read documents after confirmation. */
export async function openSelection(source) {
  if (!getSetting("enableTransfers") || !source.isOwner || openSources.has(source.uuid)) return;
  if (!game.users.activeGM) return notify("BatchGM", true);
  const targets = destinations(source);
  if (!targets.length) return notify("NoTargets", true);
  const items = selectableItems(source).map((item) => ({ id: item.id, name: item.name, quantity: quantity(item) }));
  if (!items.length) return notify("NoSelectionItems", true);
  openSources.add(source.uuid);
  try {
    const content = await renderDialogContent("transfer-selection", {
      items,
      targets,
      source: source.name,
      targetLabel: label("Target"),
      itemLabel: label("Item"),
      amountLabel: label("Amount"),
      hint: label("BatchHint"),
    });
    const selection = await foundry.applications.api.DialogV2.prompt({
      window: { title: label("MoveSelection") },
      content,
      modal: true,
      rejectClose: false,
      render: bindSelection,
      ok: { label: label("MoveSelection"), callback: readSelection },
    });
    if (selection?.entries.length)
      return await moveOwnedSelection(source, resolveDocument(selection.target), selection.entries);
  } finally {
    openSources.delete(source.uuid);
  }
}
