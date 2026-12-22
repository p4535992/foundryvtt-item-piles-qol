import { MODULE_ID } from "../../../constants.ts";
import { identity, resolve, scheduleOf } from "../targets/resolve.js";
import { controller, decisionFor, label } from "./access.js";

const flag = "closingTimeHidden";
const path = "flags." + MODULE_ID + "." + flag;
const remove = "flags." + MODULE_ID + ".-=" + flag;
const marker = (token) => token.flags?.[MODULE_ID]?.[flag];
const owner = () => game.user?.isGM && game.users.activeGM?.id === game.user.id;
const warned = new WeakSet();

// A manual edit releases our claim. Suppression lasts until this closure ends.
export function manualVisibility(token, changes, options) {
  if (options?.closingTime || !Object.hasOwn(changes, "hidden") || !marker(token)) return;
  changes[path + ".manual"] = true;
}
export function visibilityPatch(token) {
  const mark = marker(token);
  const actor = token.actor;
  const id = actor && identity(actor);
  const target = resolve(actor, false);
  const config = target && scheduleOf(actor);
  const state = config?.enabled && config.hideTokenWhenClosed ? decisionFor(actor).status : "unmanaged";
  if (mark) {
    if (mark.actor !== id || mark.token !== token.uuid || mark.previous !== false || !mark.gm) {
      if (!warned.has(token)) {
        warned.add(token);
        ui.notifications.warn(label("ambiguousToken"));
      }
      return;
    }
    if (state === "pending" || state === "unavailable" || state === "closed") return;
    return { _id: token.id, [remove]: null, ...(token.hidden && !mark.manual ? { hidden: false } : {}) };
  }
  if (state === "closed" && !token.hidden)
    return { _id: token.id, hidden: true, [path]: { actor: id, token: token.uuid, previous: false, gm: game.user.id } };
}
let writes = Promise.resolve();
let epoch = 0;
export function reconcile(tokens) {
  const current = ++epoch;
  const generation = controller.generation;
  if (!owner()) return;
  const valid = () => current === epoch && generation === controller.generation && owner();
  writes = writes
    .then(async () => {
      if (!valid()) return;
      const groups = new Map();
      for (const token of tokens) {
        if (!marker(token) && !scheduleOf(token.actor)?.hideTokenWhenClosed) continue;
        if (!groups.has(token.parent)) groups.set(token.parent, []);
        groups.get(token.parent).push(token);
      }
      for (const [scene, group] of groups) {
        if (!valid()) return;
        const updates = group
          .filter((token) => scene.tokens.get(token.id) === token)
          .map(visibilityPatch)
          .filter(Boolean);
        if (updates.length) await scene.updateEmbeddedDocuments("Token", updates, { closingTime: true });
      }
    })
    .catch(() => ui.notifications.warn(label("ambiguousToken")));
  return writes;
}
export function indexedToken(token) {
  return marker(token) || scheduleOf(token.actor)?.hideTokenWhenClosed;
}
