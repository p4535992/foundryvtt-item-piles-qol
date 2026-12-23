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

/** Read the configured quantity, treating items without that field as individual items. */
export function quantity(item) {
  const api = game.itempiles.API;
  const path = api.ITEM_QUANTITY_ATTRIBUTE;
  if (!path || !foundry.utils.hasProperty(item, path)) return 1;
  return api.getItemQuantity(item);
}
