import { MODULE_ID } from "../../../constants.ts";
// The legacy Svelte build has its own module graph. Only synchronous hook results cross it.
export const checkHook = MODULE_ID + ".closingTimeCheck";
export const changeHook = MODULE_ID + ".closingTimeChanged";
export function serviceAllowed(actor, type, user = game.user, notify = true) {
  return globalThis.Hooks?.call?.(checkHook, actor, type, user, notify) !== false;
}
