import type { DependencyCheck, ProviderDefinition } from "../core/types.ts";
import { requirement } from "../../common/module-requirement.ts";
export { requirement };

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
