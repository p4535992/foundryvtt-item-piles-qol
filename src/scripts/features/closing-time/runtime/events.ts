import type { CalendarProvider, Events, Snapshot, Span } from "../core/types.ts";
import { startOf } from "../core/evaluate.ts";

/** Build a civil query span including the previous day and the preview horizon. */
export function coverage(p: CalendarProvider, now: Snapshot, days = 1) {
  return { start: startOf(p, p.shiftCivilDays(now.date, -1)), end: startOf(p, p.shiftCivilDays(now.date, days + 1)) };
}
/** Read matching selectors and validated, deduplicated occurrences for a single span. */
export async function readEvents(p: CalendarProvider, span: Span, signal: AbortSignal): Promise<Events> {
  if (!p.listSelectors || !p.occurrences) throw Error("broken");
  const [catalog, all] = await Promise.all([p.listSelectors(signal), p.occurrences(span, signal)]);
  signal.throwIfAborted();
  if (!Array.isArray(catalog) || !Array.isArray(all)) throw Error("broken");
  const seen = new Set<string>();
  const items = all.filter((o) => {
    if (!o.eventId || !o.occurrenceKey || !Number.isFinite(o.start) || !Number.isFinite(o.end) || o.start >= o.end)
      throw Error("broken");
    const key = JSON.stringify([o.eventId, o.occurrenceKey]);
    if (o.start >= span.end || o.end <= span.start || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { catalog, items, span };
}

/** Share one in-flight public event read per client, calendar and civil span. */
export class EventCache {
  #abort = new AbortController();
  #key = "";
  #result?: Events | null;
  revision = 0;
  /** Cancel the previous read and invalidate its result. */
  clear() {
    this.#abort.abort();
    this.#abort = new AbortController();
    this.#key = "";
    this.#result = undefined;
    this.revision++;
  }
  /** Return cached events, undefined while loading, or null on failure. */
  get(p: CalendarProvider, now: Snapshot, role: string, ready: () => void) {
    const span = coverage(p, now);
    const key = JSON.stringify([p.id, now.calendarKey, span, role]);
    if (key !== this.#key) {
      this.clear();
      this.#key = key;
      const signal = this.#abort.signal;
      void readEvents(p, span, signal)
        .catch(() => null)
        .then((result) => {
          if (signal.aborted) return;
          this.#result = result;
          ready();
        });
    }
    return this.#result;
  }
}
