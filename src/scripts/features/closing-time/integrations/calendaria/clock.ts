import { nativeClock } from "../foundry-native/clock.ts";
export type DateFields = { year: number; month: number; day: number; hour?: number; minute?: number };
export type Entry = {
  id: string;
  name: string;
  visible: boolean;
  calendarId: string;
  flagData: {
    visibility: string;
    startDate: DateFields;
    endDate?: DateFields;
    allDay: boolean;
    repeat: string;
    categories: string[];
  };
};
export type Api = {
  /** Read calendar IDs and activation flags. */
  getAllCalendarMetadata(): { id: string; isActive: boolean }[];
  /** Read the selected profile, if configured. */
  getActiveCalendar(): { name: string } | null;
  /** Read the displayed date with one-based month and day. */
  getCurrentDateTime(): DateFields;
  /** Convert a Calendaria date to world seconds. */
  dateToTimestamp(date: DateFields): number;
  /** List note documents visible to this client. */
  getAllNotes(): Entry[];
  /** Expand a note within a bounded date range. */
  getNoteOccurrencesInRange(id: string, start: DateFields, end: DateFields, limit: number): DateFields[];
  /** Read category IDs and their display names. */
  getPresets(): { id: string; label: string }[];
};
/** Find the Calendaria API without initializing the module. */
export const api = () => (globalThis as typeof globalThis & { CALENDARIA?: { api: Api } }).CALENDARIA?.api;
/** Resolve the active calendar by metadata ID. */
export const active = (a: Api) => a.getAllCalendarMetadata().find((c) => c.isActive)?.id;
/** Detect competing world clocks, including the interval before Calendaria replaces the existing instance. */
export function competingClocks() {
  if (!game.modules.get("calendaria")?.active || !game.modules.get("simple-timekeeping")?.active) return false;
  return !!api()?.getActiveCalendar?.() || !Object.is(game.time.calendar?.constructor, CONFIG.time.worldCalendarClass);
}
/** Bind the Foundry clock only after checking Calendaria's current civil date. */
export function calendariaClock(a: Api) {
  const id = active(a);
  if (!id) throw Error("not-ready");
  const clock = nativeClock(game.time, JSON.stringify([game.world.id, id]), "calendaria");
  const date = a.getCurrentDateTime();
  const now = clock.snapshot();
  if (
    now.date.year !== date.year ||
    now.date.day !== date.day ||
    clock.listMonths(date.year)[date.month - 1]?.key !== now.date.monthKey
  )
    throw Error("conflict");
  return clock;
}
