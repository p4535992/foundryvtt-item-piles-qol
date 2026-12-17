/**
 * Register services and settings at initialization.
 * @module
 */

import { moduleApi } from "../api.js";
import { HandlebarsHelpers } from "../handlebars-helpers.js";
import { registerModuleApi } from "../module-registry.js";
import { registerSettings } from "../settings.js";
import { features } from "../features/index.js";

/**
 * Register the API, client settings, Handlebars helpers and query handlers.
 * @returns {void}
 */
export function onInit() {
  registerModuleApi(moduleApi);
  registerSettings();
  for (const feature of features) feature.registerSettings();
  HandlebarsHelpers.register();
}
