import type { DependencyCheck, ModuleRequirement, ProviderDefinition } from "../core/types.ts";
function compare(a: string, b: string) {
  const left = a.replace(/^v/, "").split(".").map(Number);
  const right = b.replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const delta = (left[i] ?? 0) - (right[i] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
}
/** Check a single active module against its declared version bounds. */
export function requirement({ moduleId, minimum, maximum }: ModuleRequirement): DependencyCheck {
  const mod = game.modules.get(moduleId);
  if (!mod) return { ok: false, reason: "missing", moduleId };
  if (!mod.active) return { ok: false, reason: "inactive", moduleId };
  if ((minimum || maximum) && (!mod.version || !/^[v]?\d+(?:\.\d+)*$/.test(mod.version)))
    return { ok: false, reason: "incompatible", moduleId };
  if (
    (minimum && !(compare(mod.version ?? "", minimum) >= 0)) ||
    (maximum && !(compare(mod.version ?? "", maximum) <= 0))
  )
    return { ok: false, reason: "incompatible", moduleId };
  return { ok: true };
}
/** Require a match in every dependency group before probing the API. */
export function diagnose(def: ProviderDefinition): DependencyCheck {
  try {
    for (const group of def.requires) {
      const results = group.anyOf.map(requirement);
      if (!results.some((r) => r.ok)) return results.find((r) => !r.ok && r.reason !== "missing") ?? results[0];
    }
    return def.check();
  } catch {
    return { ok: false, reason: "api-unavailable" };
  }
}
