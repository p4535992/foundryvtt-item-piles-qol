import type { CivilClock } from "../shared.ts";
import type { Moment, Snapshot, CivilDate } from "../../core/types.ts";
export type DateParts = { year: number; month: number; day: number; hour: number; minute: number; seconds: number };
export type JournalNote = {
  id: string;
  name: string;
  ownership: Record<string, number>;
  flags: Record<
    string,
    {
      noteData?: {
        calendarId: string;
        startDate: DateParts;
        endDate: DateParts;
        allDay: boolean;
        categories: string[];
        repeats: number;
      };
    }
  >;
};
export interface CalendarApi {
  /** Read the module's current timestamp. */
  timestamp(): number;
  /** Return zero-based calendar coordinates and the weekday. */
  timestampToDate(t: number): Omit<DateParts, "seconds"> & { second: number; dayOfTheWeek: number };
  /** Convert note fields, including plural seconds, to the provider epoch. */
  dateToTimestamp(date: DateParts): number;
  /** Shift an instant by a civil day interval. */
  timestampPlusInterval(t: number, interval: { day: number }): number;
  /** Read the active calendar identity, leap rules and categories. */
  getCurrentCalendar(): {
    id: string;
    name: string;
    year: { yearZero: number };
    leapYear: { rule: number; customMod: number; startingYear: number };
    noteCategories: { name: string }[];
    general: { gameWorldTimeIntegration: string };
  };
  /** Read local clock units. */
  getTimeConfiguration(): { hoursInDay: number; minutesInHour: number; secondsInMinute: number };
  /** Read weekday names in calendar order. */
  getAllWeekdays(): { name: string }[];
  /** Read intercalary flags and month lengths in calendar order. */
  getAllMonths(): {
    name: string;
    numberOfDays: number;
    numberOfLeapYearDays: number;
    intercalary: boolean;
    intercalaryInclude: boolean;
    startingWeekday: number | null;
  }[];
  /** Read accessible journal entries that carry calendar data. */
  getNotes(): JournalNote[];
  /** Resolve recurring entries on a given zero-based day. */
  getNotesForDay(y: number, m: number, d: number): JournalNote[];
}
/** Read the shared global after checking the fork manifest. */
export const api = () =>
  (globalThis as typeof globalThis & { SimpleCalendar?: { api: CalendarApi } }).SimpleCalendar?.api;
/** Bind date conversions to the active Reborn calendar and its own epoch. */
export function rebornClock(a: CalendarApi): CivilClock {
  const calendar = a.getCurrentCalendar();
  const {
    hoursInDay: hoursPerDay,
    minutesInHour: minutesPerHour,
    secondsInMinute: secondsPerMinute,
  } = a.getTimeConfiguration();
  const weekdays = a.getAllWeekdays().map((w, i) => ({ key: "w" + (i + 1), label: w.name }));
  const raw = a.getAllMonths();
  const months = raw.map((m, i) => ({ key: "m" + i, label: m.name }));
  const { rule, customMod, startingYear } = calendar.leapYear;
  // The default profile can regenerate row IDs on load. Bind the complete civil definition.
  const calendarKey = JSON.stringify([
    game.world.id,
    calendar.id,
    calendar.name,
    calendar.year.yearZero,
    rule,
    customMod,
    startingYear,
    hoursPerDay,
    minutesPerHour,
    secondsPerMinute,
    weekdays,
    raw.map((m) => [
      m.name,
      m.numberOfDays,
      m.numberOfLeapYearDays,
      m.intercalary,
      m.intercalaryInclude,
      m.startingWeekday,
    ]),
  ]);
  function fromInstant(instant: number): Snapshot {
    const d = a.timestampToDate(instant);
    const m = raw[d.month];
    const key = m.intercalary && !m.intercalaryInclude ? null : (weekdays[d.dayOfTheWeek]?.key ?? null);
    return {
      instant,
      provider: "simple-calendar-reborn",
      calendarKey,
      weekdayKey: key,
      hoursPerDay,
      minutesPerHour,
      secondsPerMinute,
      date: { year: d.year, monthKey: months[d.month].key, day: d.day + 1 },
      clock: { hour: d.hour, minute: d.minute, second: d.second },
    };
  }
  function toInstant({ date, clock }: Moment) {
    const month = months.findIndex((m) => m.key === date.monthKey);
    if (month < 0 || ![date.year, date.day, clock.hour, clock.minute, clock.second].every(Number.isSafeInteger))
      throw Error("date");
    const instant = a.dateToTimestamp({
      year: date.year,
      month,
      day: date.day - 1,
      hour: clock.hour,
      minute: clock.minute,
      seconds: clock.second,
    });
    const check = fromInstant(instant);
    if (
      !Number.isSafeInteger(instant) ||
      check.date.year !== date.year ||
      check.date.monthKey !== date.monthKey ||
      check.date.day !== date.day ||
      check.clock.hour !== clock.hour ||
      check.clock.minute !== clock.minute ||
      check.clock.second !== clock.second
    )
      throw Error("date");
    return instant;
  }
  return {
    name: calendar.name,
    fromInstant,
    toInstant,
    listMonths: () => months,
    listWeekdays: () => weekdays,
    snapshot: () => fromInstant(a.timestamp()),
    shiftCivilDays(date: CivilDate, day: number) {
      const start = toInstant({ date, clock: { hour: 0, minute: 0, second: 0 } });
      return fromInstant(a.timestampPlusInterval(start, { day })).date;
    },
  };
}
