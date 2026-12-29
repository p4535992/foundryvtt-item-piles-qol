import { MODULE_ID } from "../../constants.ts";

export const groupStorageChanged = MODULE_ID + ".groupStorageChanged";

// The provider's actor is owned by everyone. It must never be treated as a character,
// even on clients with the group inventory window disabled (including legacy windows).
export const isGroupInventory = (actor) => actor?.flags?.["beavers-party-stash"]?.stash === true;
export const isGroupCarrier = (item) => item?.flags?.["beavers-party-stash"]?.carrier === true;

let discover;
/** Optional integration point. The caller must rediscover the source before committing. */
export function registerGroupStorage(callback) {
  discover = callback;
}
export function groupStores(purpose, actor) {
  return discover?.(purpose, actor) ?? [];
}
