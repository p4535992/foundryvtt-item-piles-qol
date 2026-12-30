import { dnd5e } from "./dnd5e/index.js";
import { tidy5e } from "./tidy5e-sheet/index.js";
import { pf2e } from "./pf2e/index.js";
import { blackFlag } from "./black-flag/index.js";

export const providers = Object.freeze([tidy5e, dnd5e, pf2e, blackFlag]);

/** Use the system for document rules, and the actual registered sheet for its controls. */
export function providerFor(runtime, actorType, sheet, classes = {}) {
  return providers.find((provider) => {
    if (!provider.isActive(runtime) || actorType !== provider.actorType) return false;
    if (!sheet) return provider.id === runtime.system.id;
    return (
      provider.sheets.includes(sheet.constructor.name) ||
      Object.entries(classes).some(
        ([key, entry]) =>
          entry.cls === sheet.constructor &&
          (provider.sheets.includes(key.slice(key.indexOf(".") + 1)) ||
            (provider.id !== runtime.system.id && key.startsWith(provider.id + "."))),
      )
    );
  });
}
