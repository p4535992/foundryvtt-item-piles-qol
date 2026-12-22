/**
 * Register built-in native and positional query actions.
 * @module
 */

import { moduleApi } from "../api.ts";
import { moduleSocket } from "./module-socket.ts";
import { registerAuthority } from "../features/closing-time/runtime/gm.js";

/** Read diagnostics for the client receiving this query. */
function getStatus() {
  return moduleApi.getStatus();
}

/** Allow active callers to request module status. */
function allowActiveUser(user: User) {
  return user.active;
}

/** Register native and positional actions on this client once Item Piles is ready. */
export function registerSocketHandlers() {
  registerAuthority();
  moduleSocket.register("getStatus", getStatus, { authorize: allowActiveUser });
  moduleSocket.compat.register("getStatus", getStatus, { authorize: allowActiveUser });
}
