import type { providerRegistry } from "../integrations/registry.ts";
import type { ModuleRequirement, ModuleCheck } from "../../common/module-requirement.ts";
export type { ModuleRequirement };
export type ProviderId = keyof typeof providerRegistry;
export type ProviderSelection = ProviderId | "off";
export type DependencyCheck =
  | ModuleCheck
  | {
      ok: false;
      reason:
        | "missing"
        | "incompatible"
        | "ambiguous"
        | "api-unavailable"
        | "conflict"
        | "not-ready"
        | "probe-failed"
        | "unverified";
      moduleId?: string;
    };
export interface ProviderStatus {
  /** Check dependencies and current diagnostics without starting a provider. */
  isActivable(): boolean;
  /** Report the GM's saved choice even if the source cannot run. */
  isEnabled(): boolean;
  /** Report a fully started instance with satisfied dependencies. */
  isActive(): boolean;
  /** Explain which prerequisite or startup check failed. */
  diagnose(): DependencyCheck;
}
export interface ProviderDefinition {
  labelKey: string;
  requires: readonly { anyOf: readonly [ModuleRequirement, ...ModuleRequirement[]] }[];
  optional: readonly ModuleRequirement[];
  /** Signals emitted when an enabled module finishes initializing after Item Piles. */
  readyHooks?: readonly string[];
  /** Inspect available APIs synchronously without installing listeners. */
  check(): DependencyCheck;
  /** Build an unstarted adapter for this selection generation. */
  create(signal: AbortSignal, status: ProviderStatus): Promise<CalendarProvider>;
}
export type CalendarRef = { provider: ProviderId; calendarKey: string };
export type CivilDate = { year: number; monthKey: string; day: number };
export type Clock = { hour: number; minute: number; second: number };
export type Moment = { date: CivilDate; clock: Clock };
export type Span = { start: number; end: number };
export type Snapshot = Moment &
  CalendarRef & {
    instant: number;
    weekdayKey: string | null;
    hoursPerDay: number;
    minutesPerHour: number;
    secondsPerMinute: number;
  };
export type EventSelector =
  | { kind: "event" | "series" | "category"; id: string }
  | { kind: "occurrence"; id: string; occurrenceKey: string };
export type Choice = { selector: EventSelector; label: string };
export type Occurrence = Span & {
  eventId: string;
  occurrenceKey: string;
  seriesId?: string;
  categoryIds: readonly string[];
};
export type Change = "time" | "calendar" | "events" | "availability";
export type Capabilities = {
  dates: boolean;
  weekdays: boolean;
  eventKinds: readonly EventSelector["kind"][];
  changeEvents: boolean;
  visibility: "public" | "gm" | "mixed" | "none";
};
export interface CalendarProvider extends ProviderStatus {
  readonly id: ProviderId;
  readonly name?: string;
  /** Verify readiness and reversible calendar conversions before activation. */
  probe(): Promise<DependencyCheck>;
  /** Describe the supported rule selectors and event visibility. */
  capabilities(): Capabilities;
  /** Read one consistent instant from the selected calendar. */
  snapshot(): Snapshot;
  /** Convert a civil date and time, rejecting impossible combinations. */
  toInstant(value: Moment): number;
  /** Convert provider seconds to civil components and stable keys. */
  fromInstant(instant: number): Snapshot;
  /** Move between calendar days while respecting month boundaries. */
  shiftCivilDays(date: CivilDate, delta: number): CivilDate;
  /** Return the ordered weekday choices for the editor. */
  listWeekdays(): readonly { key: string; label: string }[];
  /** List the months present in a displayed year, including leap months. */
  listMonths(year: number): readonly { key: string; label: string }[];
  /** List choices available to this reader for the current calendar. */
  listSelectors?(signal: AbortSignal): Promise<readonly Choice[]>;
  /** Resolve events overlapping the half-open interval. */
  occurrences?(span: Span, signal: AbortSignal): Promise<readonly Occurrence[]>;
  /** Listen for time, calendar and event changes and return the unsubscribe function. */
  subscribe(onChange: (reason: Change) => void): () => void;
  /** Release remaining resources before another instance starts. */
  dispose(): void | Promise<void>;
}
export type State = "open" | "closed";
export const families = [
  "merchant",
  "container",
  "banker",
  "auctioneer",
  "workbench",
  "enchanter",
  "quartermaster",
  "appraiser",
  "composter",
] as const;
export type Family = (typeof families)[number];
export type Pair = [number, number];
export type Hours = { allDay?: boolean; windows?: { start: Pair; end: Pair }[] };
export type Rule = { id: string; effect: State } & (
  | ({ kind: "weekly"; weekdayKeys: string[] } & Hours)
  | ({ kind: "date"; date: CivilDate } & Hours)
  | { kind: "range"; start: Moment; end: Moment }
  | { kind: "event"; selector: EventSelector }
);
export interface Schedule {
  schemaVersion: 1;
  revision: number;
  enabled: boolean;
  family: Family;
  binding: CalendarRef;
  defaultState: State;
  alwaysOpen?: boolean;
  override: "auto" | "forceOpen" | "forceClosed";
  hideTokenWhenClosed: boolean;
  rules: Rule[];
}
export type Decision = {
  status: State | "pending" | "unavailable" | "unmanaged";
  reasonKey: string;
  winningRuleId?: string;
  conflicts?: string[];
  nextChangeAt?: number;
};
export type Events = { catalog: readonly Choice[]; items: readonly Occurrence[]; span: Span };
