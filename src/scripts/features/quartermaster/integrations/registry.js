import { requirement } from "../../common/module-requirement.ts";
import { enabled, serviceEnabled } from "../../common/feature-settings.js";
import vault from "./item-piles/index.js";
import stash from "./beavers-party-stash/index.js";

export const type = "quartermaster-qol";
export const preference = (id) => "quartermaster-" + id;

/** @param {import("./types.ts").Provider} def */
function provider(def) {
  function diagnose() {
    try {
      for (const check of [{ moduleId: def.id }, ...(def.requires ?? [])]) {
        const result = requirement(check);
        if (!result.ok) return result;
      }
      return def.ready() ? { ok: true } : { ok: false, reason: "api-unavailable" };
    } catch {
      return { ok: false, reason: "api-unavailable" };
    }
  }
  const isActivable = () => diagnose().ok;
  const isEnabled = () => serviceEnabled(type) && enabled(preference(def.id));
  return { ...def, diagnose, isActivable, isEnabled, isActive: () => isEnabled() && isActivable() };
}
export const providers = Object.freeze([vault, stash].map(provider));
