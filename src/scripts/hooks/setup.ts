import { initializeSettings } from "../settings.ts";
import { setupGuards } from "../features/closing-time/targets/guards.js";
import { registerConfiguredWrappers } from "../wrappers.ts";

/** Apply the saved client settings and install configured method wrappers during setup. */
export function onSetup() {
  initializeSettings();
  registerConfiguredWrappers();
  setupGuards();
}
