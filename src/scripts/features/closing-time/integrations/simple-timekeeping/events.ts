import type { Capabilities } from "../../core/types.ts";
// The Journal UI is not a public occurrence service.
/** Offer week and date rules while no public occurrence reader is verified. */
export const capabilities = (): Capabilities => ({
  dates: true,
  weekdays: true,
  changeEvents: false,
  visibility: "none",
  eventKinds: [],
});
