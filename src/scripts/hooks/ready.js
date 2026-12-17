/**
 * Activate the query service and publish the ready hook.
 * @module
 */

import { markModuleReady, moduleApi } from "../api.js";
import { MODULE_ID, MODULE_PATH } from "../constants.js";
import { registerTransferUI } from "../features/transfer-ui.js";
import { registerTransferSocket } from "../features/transfers.js";
import { registerSocketHandlers } from "../socket/handlers.js";
import { registerModuleSocket } from "../module-registry.js";
import { moduleSocket } from "../socket/module-socket.js";

/**
 * Activate services and announce API readiness.
 * @returns {Promise<void>}
 */
export async function onReady() {
  await foundry.applications.handlebars.loadTemplates([`${MODULE_PATH}/templates/module-settings.hbs`]);
  registerSocketHandlers();
  registerTransferSocket();
  moduleSocket.activate();
  try {
    registerModuleSocket(moduleSocket);
  } catch (error) {
    moduleSocket.deactivate();
    throw error;
  }
  registerTransferUI();
  markModuleReady();
  Hooks.callAll(`${MODULE_ID}.ready`, moduleApi);
}
