import type { ProviderDefinition } from "../../core/types.ts";
import { attach, requirement } from "../shared.ts";
import { clock } from "./clock.ts";
import { capabilities } from "./events.ts";
import { foundryNative } from "../foundry-native/index.ts";

const definition: ProviderDefinition = {
  labelKey: "simple-timekeeping",
  requires: [requirement("simple-timekeeping", "3.1.0")],
  optional: [],
  check() {
    const base = foundryNative.check();
    if (!base.ok) return base;
    return Object.is(game.time.calendar.constructor, CONFIG.time.worldCalendarClass)
      ? { ok: true }
      : { ok: false, reason: "not-ready" };
  },
  async create(signal, status) {
    signal.throwIfAborted();
    return attach("simple-timekeeping", status, clock(), { capabilities }, { updateWorldTime: "time" });
  },
};
export default definition;
