import { MODULE_ID, translationKey } from "../../constants.ts";
import { registerSwitch } from "../common/feature-settings.js";
import { preference, providers } from "./integrations/registry.js";

export const key = (name) => translationKey("Enchanter." + name);
export const label = (name) => game.i18n.localize(key(name));
export const settingsChanged = MODULE_ID + ".enchanterSettingsChanged";
export function registerSettings() {
  const notify = () => Hooks.callAll(settingsChanged);
  registerSwitch("enableEnchanter", { requiresReload: true, onChange: notify });
  for (const p of providers)
    game.settings.register(MODULE_ID, preference(p.id), {
      scope: "world",
      name: key("names." + p.id),
      hint: key("enableHint"),
      type: Boolean,
      default: true,
      onChange: notify,
      get config() {
        return !!game.user?.isGM && !!game.modules.get(p.id)?.active;
      },
    });
}
