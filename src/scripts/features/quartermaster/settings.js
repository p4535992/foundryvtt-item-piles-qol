import { MODULE_ID } from "../../constants.ts";
import { key } from "./labels.js";
import { registerSwitch } from "../common/feature-settings.js";
import { groupStorageChanged } from "../common/group-storage.js";
import { preference, providers } from "./integrations/registry.js";

export function registerSettings() {
  const notify = () => Hooks.callAll(groupStorageChanged);
  registerSwitch("enableQuartermaster", { requiresReload: true, onChange: notify });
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
