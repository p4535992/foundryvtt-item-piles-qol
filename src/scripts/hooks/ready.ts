import { markModuleReady, moduleApi } from "../api.ts";
import { MODULE_ID } from "../constants.ts";
import { features } from "../features/index.js";
import { requireItemPiles } from "../integrations/index.ts";
import { registerModuleSocket } from "../module-registry.ts";
import { registerSocketHandlers } from "../socket/handlers.ts";
import { moduleSocket } from "../socket/module-socket.ts";

/** Start once the host has initialized its API, inventory handlers and socket service. */
export async function onReady() {
  if (moduleApi.status !== "initializing") return;
  const host = requireItemPiles();
  let restore: (() => void) | undefined;
  try {
    registerSocketHandlers();
    moduleSocket.activate();
    restore = registerModuleSocket(moduleSocket);
    for (const feature of features) await feature.activate?.(host);
  } catch (error) {
    restore?.();
    moduleSocket.dispose();
    throw error;
  }
  markModuleReady();
  Hooks.callAll(`${MODULE_ID}.ready`, moduleApi);
}
