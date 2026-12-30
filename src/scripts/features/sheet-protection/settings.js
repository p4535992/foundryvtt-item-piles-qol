import { MODULE_ID, translationKey } from "../../constants.ts";
import { providers } from "./integrations/registry.js";

export const supported = () => providers.some((provider) => provider.isActive(game));
export const enabled = () => game.settings.get(MODULE_ID, "enableSheetProtection");
const categories = ["abilities", "skills", "level", "xp", "currency", "hp", "mode", "inventory"];
const setting = (key) => "sheetProtection" + key[0].toUpperCase() + key.slice(1);

export function registerSettings(onChange) {
  for (const key of ["enable", ...categories]) {
    game.settings.register(MODULE_ID, key === "enable" ? "enableSheetProtection" : setting(key), {
      name: translationKey("SheetProtection." + key + ".Name"),
      hint: translationKey("SheetProtection." + key + ".Hint"),
      type: Boolean,
      scope: "world",
      config: supported(),
      default: key !== "enable",
      onChange,
    });
  }
}

export function preferences() {
  return Object.fromEntries(categories.map((key) => [key, game.settings.get(MODULE_ID, setting(key))]));
}
