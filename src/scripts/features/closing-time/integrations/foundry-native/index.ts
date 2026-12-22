import type { ProviderDefinition } from "../../core/types.ts";
import { nativeClock } from "./clock.ts";
import { capabilities } from "./events.ts";
import { competingClocks } from "../calendaria/clock.ts";

export const foundryNative: ProviderDefinition = {
  labelKey: "foundry-native",
  requires: [],
  optional: [],
  check() {
    const c = game.time?.calendar;
    if (!c || !Number.isFinite(game.time.worldTime)) return { ok: false, reason: "not-ready" };
    if (competingClocks()) return { ok: false, reason: "conflict", moduleId: "calendaria" };
    return c.days &&
      c.years &&
      typeof c.timeToComponents === "function" &&
      typeof c.componentsToTime === "function" &&
      typeof c.isLeapYear === "function"
      ? { ok: true }
      : { ok: false, reason: "api-unavailable" };
  },
  async create(signal, status) {
    signal.throwIfAborted();
    const time = game.time;
    const calendar = time.calendar;
    const clock = nativeClock(time, game.world.id);
    return {
      ...status,
      ...clock,
      id: "foundry-native",
      async probe() {
        const now = clock.fromInstant(Math.floor(time.worldTime));
        return clock.toInstant(now) === now.instant ? { ok: true } : { ok: false, reason: "probe-failed" };
      },
      capabilities: () => capabilities(!!clock.listWeekdays().length),
      subscribe(callback) {
        const id = Hooks.on("updateWorldTime", () =>
          callback(calendar === game.time.calendar ? "time" : "availability"),
        );
        return () => Hooks.off("updateWorldTime", id);
      },
      dispose() {},
    };
  },
};
