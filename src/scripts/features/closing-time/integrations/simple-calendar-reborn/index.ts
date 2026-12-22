import type { ProviderDefinition } from "../../core/types.ts";
import { attach, requirement } from "../shared.ts";
import { api, rebornClock } from "./clock.ts";
import { journals } from "./events.ts";
const id = "foundryvtt-simple-calendar-reborn";
const definition: ProviderDefinition = {
  labelKey: "simple-calendar-reborn",
  readyHooks: ["simple-calendar-ready"],
  requires: [requirement(id, "2.6.1")],
  optional: [],
  check() {
    if (game.modules.get("foundryvtt-simple-calendar")?.active) return { ok: false, reason: "conflict" };
    const a = api();
    if (
      !a ||
      ![
        a.timestamp,
        a.timestampToDate,
        a.dateToTimestamp,
        a.getCurrentCalendar,
        a.getTimeConfiguration,
        a.timestampPlusInterval,
        a.getAllWeekdays,
        a.getAllMonths,
      ].every((f) => typeof f === "function")
    )
      return { ok: false, reason: "api-unavailable" };
    return a.getCurrentCalendar()?.id ? { ok: true } : { ok: false, reason: "not-ready" };
  },
  async create(signal, status) {
    signal.throwIfAborted();
    const a = api()!;
    const events =
      typeof a.getNotes === "function" && typeof a.getNotesForDay === "function"
        ? journals(a)
        : {
            capabilities: () => ({
              dates: true,
              weekdays: true,
              eventKinds: [],
              visibility: "none" as const,
              changeEvents: false,
            }),
          };
    return attach("simple-calendar-reborn", status, rebornClock(a), events, {
      "simple-calendar-date-time-change": "time",
      "simple-calendar-ready": "availability",
      createJournalEntry: "events",
      updateJournalEntry: "events",
      deleteJournalEntry: "events",
    });
  },
};
export default definition;
