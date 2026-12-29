/** Review an owned inventory and move selected quantities to one destination. @module */
import { reviews } from "../../applications/reviews.ts";
import { publicItem } from "../identification/index.js";
import { getSetting } from "../../settings.ts";
import { ownedActors, quantity } from "../common/documents.js";
import { isGroupInventory } from "../common/group-storage.js";
import { resolveDocument, selectableItems } from "./inventory.js";
import { notify } from "./dialogs.js";
import { moveOwnedSelection } from "./service.js";

const openSources = new Set();

export { ownedActors };

function inventoryRows(actor) {
  return selectableItems(actor).map((item) => ({
    id: item.id,
    ...publicItem(item),
    quantity: quantity(item),
  }));
}

/** Open one review per source actor and re-read documents after confirmation. */
export async function openSelection(source, preferredTarget = "") {
  if (
    !getSetting("enableTransfers") ||
    !source?.isOwner ||
    source.pack ||
    isGroupInventory(source) ||
    game.itempiles.API.isValidItemPile(source) ||
    openSources.has(source.uuid)
  )
    return;
  if (!game.users.activeGM) return notify("BatchGM", true);
  openSources.add(source.uuid);
  try {
    let target = preferredTarget;
    do {
      const targets = ownedActors().filter((actor) => actor.uuid !== source.uuid);
      if (!targets.length) return notify("NoTargets", true);
      const selection = await reviews.transfer({
        source: source.name,
        items: inventoryRows(source),
        targets,
        preferredTarget: target,
        targetItems: (uuid) => inventoryRows(resolveDocument(uuid)),
      });
      if (!selection) return;
      const other = resolveDocument(selection.target);
      if (!other) return notify("Changed", true);
      const moved = selection.reverse
        ? await moveOwnedSelection(other, source, selection.entries)
        : await moveOwnedSelection(source, other, selection.entries);
      if (!moved || !preferredTarget) return moved;
      target = selection.target;
    } while (
      getSetting("enableTransfers") &&
      game.users.activeGM &&
      source.isOwner &&
      resolveDocument(source.uuid) === source
    );
  } finally {
    openSources.delete(source.uuid);
  }
}
