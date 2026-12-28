import { MODULE_ID } from "../../constants.ts";
import { serviceEnabled } from "./feature-settings.js";
// The legacy Svelte build has its own module graph. Only synchronous hook results cross it.
export const checkHook = MODULE_ID + ".closingTimeCheck";
export const changeHook = MODULE_ID + ".closingTimeChanged";
/** Edge-to-edge distance in grid spaces, including large tokens. */
export function withinPileRange(a, b, limit, size = canvas.grid.size) {
  if (!limit) return true;
  const dx = Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w);
  const dy = Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h);
  return Math.floor(Math.hypot(dx, dy) / size) + 1 <= limit;
}
const opening = new Set();
export function isPileWindowOpening() {
  return opening.size > 0;
}
export function trackOpening(promise) {
  opening.add(promise);
  return promise.finally(() => opening.delete(promise));
}
export function serviceAllowed(actor, type, user = game.user, notify = true) {
  if (!serviceEnabled(type)) return false;
  return globalThis.Hooks?.call?.(checkHook, actor, type, user, notify) !== false;
}
