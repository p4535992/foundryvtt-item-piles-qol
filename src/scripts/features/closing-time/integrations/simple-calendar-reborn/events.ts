import type { api, JournalNote } from "./clock.ts";
import { eventCapabilities, selectors, occurrence, type EventReader } from "../shared.ts";
import type { Occurrence } from "../../core/types.ts";

/** Restrict Reborn note selectors and expansion to publicly observable entries. */
export function journals(a: NonNullable<ReturnType<typeof api>>): EventReader {
  const publicEntry = (entry: JournalNote) =>
    entry?.ownership?.default >= 2 && Object.values(entry.ownership).every((v) => v >= 2);
  function list() {
    const calendar = a.getCurrentCalendar();
    return a
      .getNotes()
      .filter(publicEntry)
      .flatMap((entry) => {
        const data = entry.flags["foundryvtt-simple-calendar-reborn"]?.noteData;
        if (!data || data.calendarId !== calendar.id) return [];
        const { startDate: s, endDate: e, repeats } = data;
        const recurring = repeats > 0;
        if (recurring && (s.year !== e.year || s.month !== e.month || s.day !== e.day)) return [];
        if (!data.allDay && a.dateToTimestamp(s) >= a.dateToTimestamp(e)) return [];
        return [{ id: entry.id, name: entry.name, recurring, categories: data.categories, data }];
      });
  }
  return {
    capabilities: eventCapabilities,
    async listSelectors(signal) {
      signal.throwIfAborted();
      return selectors(list(), new Map(a.getCurrentCalendar().noteCategories.map((c) => [c.name, c.name])));
    },
    async occurrences(span, signal) {
      const items: Occurrence[] = [];
      const all = list();
      for (const entry of all) {
        const { startDate: s, endDate: e, allDay } = entry.data;
        if (!entry.recurring) {
          const zero = { hour: 0, minute: 0, seconds: 0 };
          const start = a.dateToTimestamp(allDay ? { ...s, ...zero } : s);
          const end = allDay
            ? a.timestampPlusInterval(a.dateToTimestamp({ ...e, ...zero }), { day: 1 })
            : a.dateToTimestamp(e);
          items.push(occurrence(entry, start, end));
        }
      }
      for (let t = span.start; t < span.end; ) {
        signal.throwIfAborted();
        const { year, month, day } = a.timestampToDate(t);
        const ids = new Set(a.getNotesForDay(year, month, day).map((n) => n?.id));
        const next = a.timestampPlusInterval(t, { day: 1 });
        if (!(next > t)) throw Error("date");
        for (const e of all.filter((e) => e.recurring && ids.has(e.id))) {
          const start = e.data.allDay ? t : a.dateToTimestamp({ ...e.data.startDate, year, month, day });
          const end = e.data.allDay ? next : a.dateToTimestamp({ ...e.data.endDate, year, month, day });
          items.push(occurrence(e, start, end));
        }
        t = next;
      }
      return items;
    },
  };
}
