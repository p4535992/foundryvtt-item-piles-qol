import type { Capabilities } from "../../core/types.ts";
/** Advertise native date rules and the presence of a week. */
export function capabilities(weekdays: boolean): Capabilities {
  return { dates: true, weekdays, eventKinds: [], changeEvents: false, visibility: "none" };
}
