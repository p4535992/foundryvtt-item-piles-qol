export const MODULE_ID = "item-piles-qol";
export const MODULE_TITLE = "Item Piles QoL";
export const MODULE_VERSION = "14.0.0";
export const MODULE_PATH = `modules/${MODULE_ID}`;

/** Read the installed module version, falling back to the version bundled with this build. */
export function getModuleVersion() {
  return globalThis.game?.modules?.get(MODULE_ID)?.version ?? MODULE_VERSION;
}

/**
 * Build a Foundry translation key in this module's namespace.
 *
 * @param key - Translation path relative to the module ID.
 */
export function translationKey(key: string) {
  return `${MODULE_ID}.${key}`;
}
