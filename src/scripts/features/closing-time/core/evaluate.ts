import type {
  CalendarProvider,
  CivilDate,
  Decision,
  Events,
  EventSelector,
  Occurrence,
  Rule,
  Schedule,
  Snapshot,
  Span,
  Pair,
} from "./types.ts";
import { midnight, minutes, validate } from "./rules.ts";

function matches(selector: EventSelector, event: Occurrence) {
  if (selector.kind === "category") return event.categoryIds.includes(selector.id);
  if (selector.kind === "series") return event.seriesId === selector.id;
  return (
    event.eventId === selector.id && (selector.kind !== "occurrence" || selector.occurrenceKey === event.occurrenceKey)
  );
}
/** Convert local midnight with the selected calendar. */
export const startOf = (p: Pick<CalendarProvider, "toInstant">, date: CivilDate) =>
  p.toInstant({ date, clock: midnight });
function spans(r: Rule, p: CalendarProvider, now: Snapshot, events?: Events): Span[] {
  if (r.kind === "event") return events?.items.filter((e) => matches(r.selector, e)) ?? [];
  if (r.kind === "range") return [{ start: p.toInstant(r.start), end: p.toInstant(r.end) }];
  const result: Span[] = [];
  const at = (date: CivilDate, [hour, minute]: Pair) => p.toInstant({ date, clock: { hour, minute, second: 0 } });
  for (const date of [now.date, p.shiftCivilDays(now.date, -1)]) {
    const start = startOf(p, date);
    if (r.kind === "weekly") {
      const key = p.fromInstant(start).weekdayKey;
      if (key === null || !r.weekdayKeys.includes(key)) continue;
    } else if (startOf(p, r.date) !== start) continue;
    const next = () => p.shiftCivilDays(date, 1);
    if (r.allDay) result.push({ start, end: startOf(p, next()) });
    for (const w of r.windows ?? [])
      result.push({
        start: at(date, w.start),
        end: at(minutes(w.end, now) < minutes(w.start, now) ? next() : date, w.end),
      });
  }
  return result;
}
function rank(rule: Rule) {
  if (rule.kind === "weekly") return 1;
  if (rule.kind === "event") return rule.selector.kind === "category" ? 2 : 3;
  return 4;
}
/** Resolve one instant. An invalid binding or incomplete event data suspends the service. */
export function evaluate(data: Schedule, p: CalendarProvider, now: Snapshot, events?: Events): Decision {
  if (!data.enabled) return { status: "unmanaged", reasonKey: "unmanaged" };
  try {
    validate(data, p, now, events?.catalog);
    if (
      data.rules.some((r) => r.kind === "event") &&
      (!events || now.instant < events.span.start || now.instant >= events.span.end)
    )
      throw Error("broken");
    if (data.alwaysOpen) return { status: "open", reasonKey: "alwaysOpen" };
    if (data.override !== "auto")
      return { status: data.override === "forceOpen" ? "open" : "closed", reasonKey: data.override };
    const hits = data.rules.filter((r) =>
      spans(r, p, now, events).some((s) => s.start <= now.instant && now.instant < s.end),
    );
    hits.sort(
      (a, b) =>
        rank(b) - rank(a) || Number(b.effect === "closed") - Number(a.effect === "closed") || a.id.localeCompare(b.id),
    );
    const winner = hits[0];
    if (!winner) return { status: data.defaultState, reasonKey: "defaultState" };
    return {
      status: winner.effect,
      winningRuleId: winner.id,
      reasonKey: winner.kind,
      conflicts: hits.slice(1).map((r) => r.id),
    };
  } catch (e) {
    return { status: "unavailable", reasonKey: e instanceof Error ? e.message : "invalid" };
  }
}

// Walk the same boundaries for the editor and the player's next opening, including overnight carry.
function* scheduleDays(
  data: Schedule,
  p: CalendarProvider,
  first: Snapshot,
  events: Events | undefined,
  horizon: number,
) {
  validate(data, p, first, events?.catalog);
  let previous: Decision | undefined;
  for (let i = 0; i < horizon; i++) {
    const date = p.shiftCivilDays(first.date, i);
    const start = startOf(p, date);
    if (events && start >= events.span.end) return;
    const end = startOf(p, p.shiftCivilDays(date, 1));
    const day = p.fromInstant(start);
    const times = new Set([start]);
    for (const rule of data.rules)
      for (const span of spans(rule, p, day, events)) {
        for (const instant of [span.start, span.end]) if (instant > start && instant < end) times.add(instant);
      }
    const entries = [];
    for (const instant of [...times].sort((a, b) => a - b)) {
      const moment = p.fromInstant(instant);
      const decision = evaluate(data, p, moment, events);
      const changed = !!previous && previous.status !== decision.status;
      if (
        instant === start ||
        changed ||
        previous?.winningRuleId !== decision.winningRuleId ||
        JSON.stringify(previous?.conflicts) !== JSON.stringify(decision.conflicts)
      )
        entries.push({ moment, decision, changed });
      previous = decision;
    }
    yield { date, entries };
  }
}

/** Project changes from civil midnight over at least seven days, including overnight carry. */
export function preview(data: Schedule, p: CalendarProvider, first: Snapshot, events?: Events) {
  return Array.from(scheduleDays(data, p, first, events, Math.max(7, p.listWeekdays().length)));
}

/** Stop at the next verified change of access, disregarding changes of rule with the same effect. */
export function nextChange(data: Schedule, p: CalendarProvider, now: Snapshot, events?: Events) {
  if (data.alwaysOpen || data.override !== "auto" || !data.rules.length) return;
  // After today's only shift has ended, the next one can fall on the same weekday next week.
  const horizon = Math.max(7, p.listWeekdays().length + 1);
  for (const day of scheduleDays(data, p, now, events, horizon)) {
    for (const entry of day.entries) {
      if (entry.moment.instant <= now.instant) continue;
      if (entry.decision.status !== "open" && entry.decision.status !== "closed") return;
      if (entry.changed) return entry;
    }
  }
}
