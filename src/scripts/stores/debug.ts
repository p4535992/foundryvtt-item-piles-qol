import { readable } from "svelte/store";
import { DEBUG_CHANGED, getDebugEnabled } from "../settings.ts";

/** Subscribe only while a Svelte view needs the current client preference. */
export const debugEnabled = readable(false, (set) => {
  set(getDebugEnabled());
  const listener = Hooks.on(DEBUG_CHANGED, set);
  return () => Hooks.off(DEBUG_CHANGED, listener);
});
