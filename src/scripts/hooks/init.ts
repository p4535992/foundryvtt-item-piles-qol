import { moduleApi } from "../api.ts";
import { features } from "../features/index.js";
import { HandlebarsHelpers } from "../handlebars-helpers.ts";
import { registerModuleApi } from "../module-registry.ts";
import { registerSettings } from "../settings.ts";
import { assertItemPilesActive } from "../integrations/index.ts";

/** Register the public API, preferences and early scene controls before Foundry builds its toolbar. */
export function onInit() {
  registerModuleApi(moduleApi);
  assertItemPilesActive();
  registerSettings();
  for (const feature of features) feature.registerSettings?.();
  HandlebarsHelpers.register();
}
