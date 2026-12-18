import { MODULE_ID, translationKey } from "./constants.ts";
import { registerResetMenu } from "./settings-reset.ts";
import { moduleApi } from "./api.ts";
import { configureLogging, reportError } from "./logger.ts";

export const DEBUG_CHANGED = `${MODULE_ID}.debugChanged`;

export const SETTING_KEYS = Object.freeze({
  debug: "debug",
});

/** Read the issue tracker from the installed module's manifest. */
export function getIssueTrackerUrl() {
  const url = URL.parse(game.modules.get(MODULE_ID)?.bugs ?? "");
  return url?.protocol === "https:" || url?.protocol === "http:" ? url.href : null;
}

/** Add a Svelte window launcher and an optional issue link beside this module's registered settings. */
function addSettingsActions(_app: unknown, element: HTMLElement) {
  const settings =
    element.querySelector(`[name="${MODULE_ID}.${SETTING_KEYS.debug}"]`)?.closest(".form-group")?.parentElement ??
    element.querySelector(`.tab[data-tab="${MODULE_ID}"]`);
  if (!settings || settings.querySelector(`[id="${MODULE_ID}-settings-actions"]`)) return;

  const row = document.createElement("div");
  row.id = `${MODULE_ID}-settings-actions`;
  row.className = "form-group";
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = game.i18n.localize(translationKey("Application.Title"));
  open.addEventListener("click", () => {
    void moduleApi.openSettings().catch((error) => reportError("Opening module settings", error));
  });
  row.append(open);
  settings.append(row);

  const href = getIssueTrackerUrl();
  if (!href) return;

  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = game.i18n.localize(translationKey("Settings.ReportIssue"));

  row.append(link);
}

/** Register the client debug preference, reset menu, and issue tracker link. */
export function registerSettings() {
  game.settings.register(MODULE_ID, SETTING_KEYS.debug, {
    name: translationKey("Settings.Debug.Name"),
    hint: translationKey("Settings.Debug.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (debug) => {
      configureLogging({ debug: Boolean(debug) });
      Hooks.callAll(DEBUG_CHANGED, Boolean(debug));
    },
  });
  registerResetMenu();
  Hooks.on("renderSettingsConfig", addSettingsActions);
}

/** Apply the saved debug preference to the logger after Foundry has registered the settings. */
export function initializeSettings() {
  // Stored settings become readable during setup, after registration in init.
  configureLogging({ debug: getDebugEnabled() });
}

/** Read the current client's debug preference. */
export function getDebugEnabled() {
  return Boolean(game.settings.get(MODULE_ID, SETTING_KEYS.debug));
}

/**
 * Save the debug preference for the current client.
 *
 * @param enabled - Whether to enable module debug messages.
 */
export async function setDebugEnabled(enabled: boolean) {
  if (typeof enabled !== "boolean") throw new TypeError("The debug setting must be a boolean.");
  return game.settings.set(MODULE_ID, SETTING_KEYS.debug, enabled);
}

/** Read a registered QoL world preference without changing existing setting keys. */
export function getSetting(key: string) {
  return game.settings.get(MODULE_ID, key);
}
