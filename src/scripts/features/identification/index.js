import dnd from "./integrations/dnd5e/index.js";
import pf from "./integrations/pf2e/index.js";
import dh from "./integrations/dh-unidentified/index.js";
import rarity from "./integrations/sc-item-rarity-colors/index.js";
import inhibitor from "./integrations/gambitsIdentificationInhibitor/index.js";
import piles from "./integrations/item-piles/index.js";
import { MODULE_ID, translationKey } from "../../constants.ts";
import { publicText } from "../common/public-text.js";

export const identification = {
  registerSettings() {
    for (const purpose of ["Workbench", "Enchanter"]) {
      const name = "allowUnidentified" + purpose;
      game.settings.register(MODULE_ID, name, {
        name: translationKey("Settings." + name + ".Name"),
        hint: translationKey("Settings." + name + ".Hint"),
        scope: "world",
        config: true,
        type: Boolean,
        default: false,
        onChange: () => Hooks.callAll(MODULE_ID + "." + purpose.toLowerCase() + "SettingsChanged"),
      });
    }
  },
};

// Status checks also run on plain Item Piles transaction data and before optional APIs are ready.
const providers = [dh, pf, dnd];
export function unidentified(item) {
  return !!item && (providers.some((p) => p.matches(item)) || item.isIdentified === false);
}
export function usableItem(item, purpose) {
  return !unidentified(item) || globalThis.game?.settings?.get?.(MODULE_ID, "allowUnidentified" + purpose) === true;
}

export function providerFor(item) {
  const provider = providers.find((p) => p.matches(item));
  if (provider?.isActivable(item)) return provider;
}

/** Never substitute an unidentified item's real name or image when a mask is incomplete. */
export function publicItem(item) {
  if (!unidentified(item)) return { name: item.name, img: item.img };
  const mask = providers.find((p) => p.matches(item))?.mask(item) ?? {};
  const name =
    (typeof mask.name === "string" && mask.name.trim()) || game.i18n.localize(translationKey("Identification.unknown"));
  const img = rarity.isActivable() ? rarity.mask().img : mask.img || "icons/svg/mystery-man.svg";
  return { name, img, description: publicText(mask.description) };
}

export function appraisable(item) {
  return unidentified(item) && piles.visible(item);
}
export function companions() {
  return [piles, rarity, inhibitor].filter((p) => p.isActivable()).map((p) => game.modules.get(p.id).title);
}
