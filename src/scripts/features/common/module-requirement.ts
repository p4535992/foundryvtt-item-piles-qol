export type ModuleRequirement = {
  moduleId: string;
  minimum?: string;
  maximum?: string;
  /** Additional limits of the adapter itself, independent of the installed manifest. */
  systems?: readonly string[];
};
export type ModuleCheck =
  | { ok: true }
  | { ok: false; reason: "missing" | "inactive" | "incompatible" | "unsupported-system"; moduleId: string };

function compare(a: string, b: string) {
  const left = a.replace(/^v/, "").split(".").map(Number);
  const right = b.replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const delta = (left[i] ?? 0) - (right[i] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

/** Compare numeric version components against inclusive bounds. A bounded check needs a known version. */
export function matchesVersion(version?: string, { minimum, maximum }: { minimum?: string; maximum?: string } = {}) {
  if (!minimum && !maximum) return true;
  if (!version || !/^v?\d+(?:\.\d+)*$/.test(version)) return false;
  return (!minimum || compare(version, minimum) >= 0) && (!maximum || compare(version, maximum) <= 0);
}

/** Match the installed module and its supported systems before touching any provider API. */
export function requirement({ moduleId, systems, ...bounds }: ModuleRequirement): ModuleCheck {
  const mod = game.modules.get(moduleId);
  if (!mod) return { ok: false, reason: "missing", moduleId };
  if (!mod.active) return { ok: false, reason: "inactive", moduleId };
  const declared = Array.from(mod.relationships?.systems?.values() ?? []);
  if (systems?.length && !systems.includes(game.system?.id))
    return { ok: false, reason: "unsupported-system", moduleId };
  if (declared.length) {
    const supported = declared.filter((entry) => entry.id === game.system?.id);
    if (!supported.length) return { ok: false, reason: "unsupported-system", moduleId };
    if (!supported.some((entry) => matchesVersion(game.system.version, entry.compatibility)))
      return { ok: false, reason: "incompatible", moduleId };
  }
  if (!matchesVersion(mod.version ?? undefined, bounds)) return { ok: false, reason: "incompatible", moduleId };
  return { ok: true };
}
