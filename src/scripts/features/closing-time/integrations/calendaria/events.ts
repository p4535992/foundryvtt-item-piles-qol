import type { Api, DateFields } from "./clock.ts";
import { active } from "./clock.ts";
import { selectors, eventCapabilities, occurrence, type CivilClock, type EventReader } from "../shared.ts";
import type { Occurrence } from "../../core/types.ts";
import { startOf } from "../../core/evaluate.ts";

/** Read public Calendaria notes, preset categories and their occurrences. */
export function notes(a: Api, clock: CivilClock): EventReader {
  const calendarId = active(a);
  function civil(d: DateFields) {
    const monthKey = clock.listMonths(d.year)[d.month - 1]?.key;
    if (!monthKey) throw Error("date");
    return { year: d.year, monthKey, day: d.day };
  }
  function fields(t: number) {
    const { date } = clock.fromInstant(t);
    const month = clock.listMonths(date.year).findIndex((m) => m.key === date.monthKey) + 1;
    return { year: date.year, month, day: date.day };
  }
  function list() {
    return a.getAllNotes().flatMap((n) => {
      const d = n.flagData;
      if (
        !n.visible ||
        d?.visibility !== "visible" ||
        n.calendarId !== calendarId ||
        !d.startDate ||
        (!d.allDay && !d.endDate)
      )
        return [];
      const start = d.allDay ? startOf(clock, civil(d.startDate)) : a.dateToTimestamp(d.startDate);
      const end = d.allDay
        ? startOf(clock, clock.shiftCivilDays(civil(d.endDate ?? d.startDate), 1))
        : a.dateToTimestamp(d.endDate!);
      if (!(end > start)) return [];
      return [
        {
          id: n.id,
          name: n.name,
          categories: d.categories,
          recurring: d.repeat !== "never",
          start,
          end,
          allDay: d.allDay,
        },
      ];
    });
  }
  return {
    capabilities: eventCapabilities,
    async listSelectors(signal) {
      signal.throwIfAborted();
      return selectors(list(), new Map(a.getPresets().map((p) => [p.id, p.label])));
    },
    async occurrences(span, signal) {
      const result: Occurrence[] = [];
      for (const e of list()) {
        signal.throwIfAborted();
        if (!e.recurring) {
          result.push(occurrence(e, e.start, e.end));
          continue;
        }
        const duration = e.end - e.start;
        const matches = a.getNoteOccurrencesInRange(e.id, fields(span.start - duration), fields(span.end), 1024);
        if (matches.length >= 1024) throw Error("broken");
        for (const match of matches) {
          const start = e.allDay ? startOf(clock, civil(match)) : a.dateToTimestamp(match);
          result.push(occurrence(e, start, start + duration));
        }
      }
      return result;
    },
  };
}
