import type { CalendarProvider, Schedule, Choice, Pair, Snapshot, EventSelector } from "./types.ts";
import { families } from "./types.ts";
/** Match provider IDs and, for individual replicas, the occurrence identity. */
export function sameSelector(a: EventSelector, b: EventSelector) {
  return (
    a.kind === b.kind &&
    a.id === b.id &&
    (a.kind !== "occurrence" || (b.kind === "occurrence" && a.occurrenceKey === b.occurrenceKey))
  );
}
/** Validate local clock units and count elapsed minutes since midnight. */
export function minutes(pair: Pair, now: Snapshot) {
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !pair.every((n) => Number.isInteger(n) && n >= 0) ||
    pair[0] >= now.hoursPerDay ||
    pair[1] >= now.minutesPerHour
  )
    throw Error("hours");
  return pair[0] * now.minutesPerHour + pair[1];
}
export const midnight = { hour: 0, minute: 0, second: 0 };
const validId = (id: string) => typeof id === "string" && id.trim().length > 0;
const state = (value: string) => value === "open" || value === "closed";
/** Reject unsafe bindings, invalid dates, unknown selectors and malformed schedule fields before use. */
export function validate(data: Schedule, p: CalendarProvider, now: Snapshot, catalog: readonly Choice[] = []) {
  if (data.schemaVersion !== 1) throw Error("schema");
  if (!data.binding || data.binding.provider !== p.id || data.binding.calendarKey !== now.calendarKey)
    throw Error("remap");
  if (
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !families.includes(data.family) ||
    typeof data.enabled !== "boolean" ||
    (data.alwaysOpen !== undefined && typeof data.alwaysOpen !== "boolean") ||
    typeof data.hideTokenWhenClosed !== "boolean" ||
    !state(data.defaultState) ||
    !["auto", "forceOpen", "forceClosed"].includes(data.override) ||
    !Array.isArray(data.rules)
  )
    throw Error("invalid");
  const ids = new Set<string>();
  const days = new Set(p.listWeekdays().map((d) => d.key));
  for (const r of data.rules) {
    if (!validId(r.id) || ids.has(r.id) || !state(r.effect)) throw Error("invalid");
    ids.add(r.id);
    if (r.kind === "event") {
      const s = r.selector;
      if (
        !s ||
        !validId(s.id) ||
        (s.kind === "occurrence" && !validId(s.occurrenceKey)) ||
        !p.capabilities().eventKinds.includes(s.kind) ||
        !catalog.some((c) => sameSelector(c.selector, s))
      )
        throw Error("broken");
    } else if (r.kind === "range") {
      if (!(p.toInstant(r.start) < p.toInstant(r.end))) throw Error("date");
    } else if (r.kind === "weekly" || r.kind === "date") {
      if (r.kind === "weekly") {
        if (!Array.isArray(r.weekdayKeys) || !r.weekdayKeys.length || r.weekdayKeys.some((k) => !days.has(k)))
          throw Error("weekday");
      } else p.toInstant({ date: r.date, clock: midnight });
      if (r.allDay === true) {
        if (r.windows?.length) throw Error("hours");
      } else {
        if (!Array.isArray(r.windows) || !r.windows.length) throw Error("hours");
        for (const w of r.windows) if (minutes(w.start, now) === minutes(w.end, now)) throw Error("hours");
      }
    } else throw Error("invalid");
  }
}
