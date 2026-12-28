import { MODULE_ID, translationKey } from "../../constants.ts";
import { registerSwitch, serviceEnabled } from "../common/feature-settings.js";
import { preference, providers, type } from "./integrations/registry.ts";

/** Build a translation key for a Workbench control. */
export const key = (name: string) => translationKey("Workbench." + name);
/** Translate a Workbench label in the current client language. */
export const label = (name: string) => game.i18n.localize(key(name));
export const settingsChanged = MODULE_ID + ".workbenchSettingsChanged";
const craftView = "workbenchCraftView";
/** Whether Craft opens the shared workbench sheet in this world. */
export const useCraftSheet = () => String(game.settings.get(MODULE_ID, craftView)) === "workbench";
const hidePreference = (id: string, gm: boolean) => (gm ? "workbench-hide-gm-" : "workbench-hide-") + id;

/** Keep preferences registered even when their module is inactive, but show only active modules to the GM. */
export function registerSettings() {
  const notify = () => {
    Hooks.callAll(settingsChanged);
  };
  registerSwitch("enableWorkbench", { requiresReload: true, onChange: notify });
  registerSwitch("workbenchStackIngredientsByName", { onChange: notify });
  game.settings.register(MODULE_ID, craftView, {
    name: key("craftView"),
    hint: key("craftViewHint"),
    scope: "world",
    config: true,
    type: String,
    choices: { native: key("nativeView"), workbench: key("sharedView") },
    default: "workbench",
    onChange: notify,
  });
  for (const p of providers) {
    const toggle = (setting: string, name: string, hint: string, initial: boolean) =>
      game.settings.register(MODULE_ID, setting, {
        name: key(name + "." + p.id),
        hint: key(hint),
        scope: "world",
        get config() {
          return !!game.user?.isGM && !!game.modules.get(p.id)?.active;
        },
        type: Boolean,
        default: initial,
        onChange: notify,
      });
    toggle(preference(p.id), "names", p.shortcuts ? "enableHint" : "sheetHint", true);
    if (p.shortcuts) {
      toggle(hidePreference(p.id, false), "hidePlayers", "hideHint", false);
      toggle(hidePreference(p.id, true), "hideGM", "hideHint", false);
    }
  }
}

/** CSS covers late renders without mutating another module's settings, handlers or templates. */
export function applyShortcuts() {
  const id = MODULE_ID + "-workbench-shortcuts";
  document.getElementById(id)?.remove();
  if (!serviceEnabled(type)) return;
  const selectors = providers
    .filter((p) => p.shortcuts && game.settings.get(MODULE_ID, hidePreference(p.id, game.user.isGM)) && p.isActive())
    .map((p) => p.shortcuts);
  if (!selectors.length) return;
  const style = document.createElement("style");
  style.id = id;
  style.textContent = selectors.map((s) => s + " { display: none !important; }").join("\n");
  document.head.append(style);
}
