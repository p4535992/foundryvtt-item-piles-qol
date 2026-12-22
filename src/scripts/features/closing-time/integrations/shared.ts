import type {
  CalendarProvider,
  Change,
  ProviderId,
  ProviderStatus,
  Choice,
  Occurrence,
  Capabilities,
} from "../core/types.ts";
export type CivilClock = Pick<
  CalendarProvider,
  "name" | "snapshot" | "toInstant" | "fromInstant" | "listMonths" | "listWeekdays" | "shiftCivilDays"
>;
export type EventReader = Pick<CalendarProvider, "capabilities" | "listSelectors" | "occurrences">;
/** Combine a clock and event reader with a single disposable set of hooks. */
export function attach(
  id: ProviderId,
  status: ProviderStatus,
  clock: CivilClock,
  reader: EventReader,
  signals: Record<string, Change>,
): CalendarProvider {
  const listeners: [string, number][] = [];
  const off = () => {
    for (const [name, key] of listeners.splice(0)) Hooks.off(name, key);
  };
  return {
    ...clock,
    ...status,
    ...reader,
    id,
    async probe() {
      const now = clock.snapshot();
      if (clock.toInstant(clock.fromInstant(Math.floor(now.instant))) !== Math.floor(now.instant))
        return { ok: false, reason: "probe-failed" };
      return { ok: true };
    },
    subscribe(notify) {
      for (const [name, reason] of Object.entries(signals))
        listeners.push([name, Hooks.on(name, () => notify(reason))]);
      return off;
    },
    dispose: off,
  };
}

/** Restrict an adapter to the locally verified module version. */
export function requirement(moduleId: string, version: string) {
  return { anyOf: [{ moduleId, minimum: version, maximum: version }] as const };
}
/** Describe public note sources without a stable replica selector. */
export const eventCapabilities = (): Capabilities => ({
  dates: true,
  weekdays: true,
  changeEvents: true,
  eventKinds: ["event", "series", "category"],
  visibility: "public",
});
/** Build public event and category choices with distinct identities. */
export function selectors(
  events: { id: string; name: string; recurring: boolean; categories: string[] }[],
  categories: Map<string, string>,
) {
  const choices: Choice[] = [];
  const used = new Set<string>();
  for (const e of events) {
    choices.push({ selector: { kind: e.recurring ? "series" : "event", id: e.id }, label: e.name });
    for (const id of e.categories)
      if (!used.has(id) && categories.has(id)) {
        used.add(id);
        choices.push({ selector: { kind: "category", id }, label: categories.get(id)! });
      }
  }
  return choices;
}
/** Normalize one positive duration and preserve the source IDs. */
export function occurrence(
  event: { id: string; recurring: boolean; categories: string[] },
  start: number,
  end: number,
): Occurrence {
  if (!(end > start)) throw Error("broken");
  return {
    start,
    end,
    eventId: event.id,
    seriesId: event.recurring ? event.id : undefined,
    categoryIds: event.categories,
    occurrenceKey: String(start),
  };
}
