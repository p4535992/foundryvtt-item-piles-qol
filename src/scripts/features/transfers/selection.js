/** Review an owned inventory and move selected quantities to one destination. @module */
import { reviews } from "../../applications/reviews.ts";
import { getSetting } from "../../settings.ts";
import { quantity, resolveDocument, selectableItems } from "./inventory.js";
import { notify } from "./dialogs.js";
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
    const selection = await reviews.transfer({
      items,
      targets,
      source: source.name,
    });
    if (selection?.entries.length)
      return await moveOwnedSelection(source, resolveDocument(selection.target), selection.entries);
  } finally {
    openSources.delete(source.uuid);
  }
}
