import { isGroupInventory } from "./group-storage.js";

/** Offer owned inventories, retaining the UUID of each visible synthetic token actor. */
export function ownedActors() {
  const tokens = globalThis.canvas?.tokens?.placeables ?? [];
  const choices = new Map();
  for (const actor of [...game.actors, ...tokens.filter((token) => token.visible).map((token) => token.actor)]) {
    if (actor?.isOwner && !actor.pack && !isGroupInventory(actor) && !game.itempiles.API.isValidItemPile(actor))
      choices.set(actor.uuid, { uuid: actor.uuid, name: actor.token?.name ?? actor.name, img: actor.img });
  }
  return Array.from(choices.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/** Both the schedule editor and the builder must act on the current document. */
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

/** Exclude items the GM has hidden from the pile's visitors. */
export function hiddenPileItem(item) {
  return !!item.getFlag("item-piles", "item")?.hidden;
}

/** Read the configured quantity, treating items without that field as individual items. */
export function quantity(item) {
  const api = game.itempiles.API;
  const path = api.ITEM_QUANTITY_ATTRIBUTE;
  if (!path || !foundry.utils.hasProperty(item, path)) return 1;
  return api.getItemQuantity(item);
}
