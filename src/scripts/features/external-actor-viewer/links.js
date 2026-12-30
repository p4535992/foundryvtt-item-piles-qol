// Match the External Actor Viewer link format, including installations under a route prefix.
export function linkedCharacter() {
  if (!globalThis.location) return;
  const query = new URLSearchParams(globalThis.location.search);
  if (query.get("externalActorViewer") !== "true" || (query.has("worldId") && query.get("worldId") !== game.world.id))
    return;
  const id = query.get("actorId");
  if (id && /^[a-zA-Z0-9_-]{1,64}$/.test(id)) return game.actors.get(id);
}

export async function copySheetLink(actor) {
  if (!game.user.isGM || game.actors.get(actor.id) !== actor) return;
  const url = new URL(foundry.utils.getRoute("game"), window.location.origin);
  url.searchParams.set("externalActorViewer", "true");
  url.searchParams.set("worldId", game.world.id);
  url.searchParams.set("actorId", actor.id);
  await game.clipboard.copyPlainText(url.href);
}

export function clearSheetLink(actor) {
  // When the standalone viewer is present it owns the URL until its native window closes.
  if (game.modules.get("external-actor-viewer")?.active || linkedCharacter() !== actor) return;
  const url = new URL(window.location.href);
  for (const key of ["actorId", "worldId", "externalActorViewer"]) url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", url);
}
