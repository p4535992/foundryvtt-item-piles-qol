import type { DependencyCheck } from "../../core/types.ts";
/** Report original V14 startup failures and collisions with the Reborn global. */
export function probeClock(): DependencyCheck {
  if (game.modules.get("foundryvtt-simple-calendar-reborn")?.active) return { ok: false, reason: "conflict" };
  // 2.4.18 publishes a global but throws during initialization in the V14 lab.
  return {
    ok: false,
    reason: game.modules.get("foundryvtt-simple-calendar")?.version === "2.4.18" ? "incompatible" : "unverified",
  };
}
