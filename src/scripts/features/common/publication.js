import { MODULE_ID } from "../../constants.ts";

export const allScenes = (actor) => actor?.getFlag?.(MODULE_ID, "availableOnAllScenes") === true;
export function selectedScenes(actor) {
  const ids = actor?.getFlag?.(MODULE_ID, "availableOnScenes");
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

/** A remote GM checks the visitor's viewed scene, never the GM's own canvas or a client-supplied ID. */
export function publishedFor(actor, user = game.user) {
  if (!actor || actor.isToken || actor.pack) return false;
  if (allScenes(actor)) return true;
  const sceneId = user === game.user ? (globalThis.canvas?.scene?.id ?? user?.viewedScene) : user?.viewedScene;
  return !!sceneId && selectedScenes(actor).includes(sceneId) && !!game.scenes?.get(sceneId);
}
