import { requirement } from "../../common/module-requirement.ts";
import { enabled, serviceEnabled } from "../../common/feature-settings.js";
import imbued from "./beavers-imbued-gear/index.js";
import sockets from "./sc-simple-sockets/index.js";
import runic from "./gm-runic-items/index.js";
import upgrades from "./upgradable-items/index.js";
import ascendant from "./sc-ascendant-items/index.js";
import display from "./n-pf2e-rune-display/index.js";
import runesmith from "./pf2e-runesmith-assistant/index.js";

export const type = "enchanter-qol";
export const preference = (id) => "enchanter-" + id;

// Check the installed dependency chain. Beaver's releases can change it independently of QoL.
function check(moduleId, seen = new Set(), bounds = {}) {
  const result = requirement({ moduleId, minimum: bounds.minimum, maximum: bounds.maximum, systems: bounds.systems });
  if (!result.ok || seen.has(moduleId)) return result;
  seen.add(moduleId);
  const mod = game.modules.get(moduleId);
  for (const dep of mod.relationships?.requires?.values() ?? []) {
    if (dep.type && dep.type !== "module") continue;
    const child = check(dep.id, seen, dep.compatibility);
    if (!child.ok) return child;
  }
  return result;
}

/** @param {import("./types.ts").Provider} def */
function provider(def) {
  function diagnose() {
    try {
      const seen = new Set();
      const result = check(def.id, seen, { systems: def.system ? [def.system] : undefined });
      if (!result.ok) return result;
      for (const id of def.requires ?? []) {
        if (seen.has(id)) continue;
        const dependency = check(id, seen);
        if (!dependency.ok) return dependency;
      }
      if (def.ready && !def.ready()) return { ok: false, reason: "api-unavailable" };
      return result;
    } catch {
      return { ok: false, reason: "api-unavailable" };
    }
  }
  const isActivable = () => diagnose().ok;
  const isEnabled = () => serviceEnabled(type) && enabled(preference(def.id));
  return { ...def, diagnose, isActivable, isEnabled, isActive: () => isEnabled() && isActivable() };
}
export const providers = Object.freeze([imbued, sockets, runic, upgrades, ascendant, display, runesmith].map(provider));

/** Missing station preferences allow all enabled modules. An explicit empty list allows none. */
export function catalog(ids) {
  return providers.filter((p) => (ids == null || (Array.isArray(ids) && ids.includes(p.id))) && p.isActive());
}
