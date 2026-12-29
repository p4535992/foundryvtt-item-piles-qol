import { serviceAllowed, withinPileRange, trackOpening } from "./service-access.js";
import { registerServiceWindow, serviceEnabled } from "./feature-settings.js";
import { reportError } from "../../logger.ts";
import { isGroupInventory } from "./group-storage.js";

/** Keep the clicked token and inspecting character when the host only passes a linked actor. */
export function registerStation(host, type, label, open) {
  let clicked;
  function render(doc, inspectingTarget) {
    const station = doc.actor ?? doc;
    const token = clicked?.actor === station ? clicked : station.token;
    if (serviceAllowed(station, type)) {
      const source = inspectingTarget?.actor ?? inspectingTarget;
      void trackOpening(open(station, source || game.user.character, token)).catch((error) =>
        reportError(label("title"), error),
      );
    }
    return false;
  }
  if (!registerServiceWindow(host, type, render)) return false;
  // The host passes only the actor to preRenderInterface, including for linked tokens.
  if (host.hooks.PILE?.PRE_CLICK)
    Hooks.on(host.hooks.PILE.PRE_CLICK, (doc) => {
      if (doc?.documentName !== "Token" || doc.actor?.getFlag("item-piles", "data")?.type !== type) return;
      clicked = doc;
      queueMicrotask(() => {
        if (clicked === doc) clicked = undefined;
      });
    });
  return true;
}

/** Only an enabled station still attached to its original world or token is usable. */
export function isStation(station, type) {
  const data = station?.getFlag?.("item-piles", "data");
  return (
    station?.documentName === "Actor" &&
    !station.pack &&
    data?.enabled &&
    data.type === type &&
    serviceEnabled(type) &&
    foundry.utils.fromUuidSync(station.uuid) === station
  );
}

/** Preserve the Item Piles visit. Recheck a local interaction when switching character or starting work. */
export function canVisit(type, station, actor, token, user = game.user) {
  if (
    !isStation(station, type) ||
    !actor ||
    !(user === game.user ? actor.isOwner : actor.testUserPermission(user, "OWNER")) ||
    actor.pack ||
    isGroupInventory(actor) ||
    game.itempiles.API.isValidItemPile(actor) ||
    !serviceAllowed(station, type, user, false)
  )
    return false;
  if (!token || user.isGM) return true;
  if (
    token.actor !== station ||
    token.hidden ||
    token.isSecret ||
    !token.object?.visible ||
    token.parent !== canvas.scene
  )
    return false;
  const limit = game.itempiles.API.getActorFlagData(station).distance;
  return (
    !limit ||
    canvas.tokens.placeables.some(
      (t) => t.actor === actor && !t.document.hidden && withinPileRange(t, token.object, limit),
    )
  );
}
