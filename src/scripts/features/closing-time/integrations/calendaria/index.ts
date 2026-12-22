import type { ProviderDefinition } from "../../core/types.ts";
import { attach, requirement } from "../shared.ts";
import { api, active, calendariaClock, competingClocks } from "./clock.ts";
import { notes } from "./events.ts";
import { capabilities } from "../foundry-native/events.ts";

const definition: ProviderDefinition = {
  labelKey: "calendaria",
  readyHooks: ["calendaria.ready", "calendaria.calendarSwitched", "calendaria.remoteCalendarSwitch"],
  requires: [requirement("calendaria", "1.4.14"), { anyOf: [{ moduleId: "3ds-atlas" }] }],
  optional: [],
  check() {
    const a = api();
    if (
      !a ||
      ![a.getCurrentDateTime, a.getActiveCalendar, a.getAllCalendarMetadata, a.dateToTimestamp].every(
        (f) => typeof f === "function",
      )
    )
      return { ok: false, reason: "api-unavailable" };
    if (competingClocks()) return { ok: false, reason: "conflict", moduleId: "simple-timekeeping" };
    if (!a.getActiveCalendar() || !active(a)) return { ok: false, reason: "not-ready" };
    if (game.time.calendar?.name !== a.getActiveCalendar()?.name) return { ok: false, reason: "conflict" };
    return { ok: true };
  },
  async create(signal, status) {
    signal.throwIfAborted();
    const a = api()!;
    const clock = calendariaClock(a);
    const events = [a.getAllNotes, a.getNoteOccurrencesInRange, a.getPresets].every((f) => typeof f === "function")
      ? notes(a, clock)
      : { capabilities: () => capabilities(true) };
    return attach("calendaria", status, clock, events, {
      updateWorldTime: "time",
      "calendaria.ready": "availability",
      "calendaria.dateTimeChange": "time",
      "calendaria.remoteDateChange": "time",
      "calendaria.remoteCalendarSwitch": "availability",
      "calendaria.calendarSwitched": "availability",
      "calendaria.calendarUpdated": "availability",
      "calendaria.noteCreated": "events",
      "calendaria.noteUpdated": "events",
      "calendaria.noteDeleted": "events",
      "calendaria.presetsChanged": "events",
      createJournalEntry: "events",
      updateJournalEntry: "events",
      deleteJournalEntry: "events",
      createJournalEntryPage: "events",
      updateJournalEntryPage: "events",
      deleteJournalEntryPage: "events",
    });
  },
};
export default definition;
