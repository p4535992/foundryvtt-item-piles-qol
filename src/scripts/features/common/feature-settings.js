import { MODULE_ID, translationKey } from "../../constants.ts";

/**
 * Expose a previously always-on tool as a world preference without changing existing worlds.
 * @param {string} key - Name of the preference and its translation group.
 * @param {{requiresReload?: boolean, onChange?: () => void}} [options] - Activation behavior.
 */
export function registerSwitch(key, { requiresReload = false, onChange } = {}) {
  game.settings.register(MODULE_ID, key, {
    name: translationKey("Settings." + key + ".Name"),
    hint: translationKey("Settings." + key + ".Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload,
    ...(onChange && { onChange }),
  });
}

export function enabled(key) {
  return game.settings?.get?.(MODULE_ID, key) !== false;
}

export function directoryEnabled() {
  return enabled("enableTransfers") && enabled("enableTradeDirectory");
}

/** Leave the standalone modules and ordinary Item Piles inventories alone. */
export function serviceEnabled(type) {
  if (type === "banker-qol") return enabled("enableBankers");
  if (type === "auctioneer-qol") return enabled("enableAuctioneer");
  if (type === "workbench-qol") return enabled("enableWorkbench");
  if (type === "enchanter-qol") return enabled("enableEnchanter");
  if (type === "quartermaster-qol") return enabled("enableQuartermaster");
  if (type === "composter-qol") return enabled("enableComposter");
  if (type === "appraiser-qol") return enabled("enableAppraiser");
  if (type === "merchant-qol") return enabled("enableMerchantQoL");
  if (type === "container-qol") return enabled("enableContainerQoL");
  return true;
}

/** Retain the saved type while preventing Item Piles from opening it as an ordinary inventory. */
export function registerServiceWindow(host, type, render) {
  const registered = serviceEnabled(type);
  Hooks.on(host.hooks.PRE_RENDER_INTERFACE, (doc, ...args) => {
    const actor = doc?.actor ?? doc;
    if (actor?.getFlag?.("item-piles", "data")?.type !== type) return;
    if (registered && serviceEnabled(type)) return render(doc, ...args);
    ui.notifications.warn(game.i18n.localize(translationKey("Settings.DisabledService")));
    return false;
  });
  return registered;
}
