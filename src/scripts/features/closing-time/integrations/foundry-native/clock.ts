import type { CivilClock } from "../shared.ts";
import type GameTime from "@client/helpers/time.mjs";
import type { CivilDate, Moment, Snapshot, ProviderId } from "../../core/types.ts";

/** Adapt a Foundry calendar to reversible civil dates without advancing world time. */
export function nativeClock(
  time: Pick<GameTime, "calendar" | "worldTime">,
  world: string,
  provider: ProviderId = "foundry-native",
): CivilClock {
  const calendar = time.calendar;
  const { days, years } = calendar;
  const months = calendar.months?.values ?? [];
  const { hoursPerDay, minutesPerHour, secondsPerMinute } = days;
  const local = (name: string) => globalThis.game?.i18n?.localize(name) ?? name;
  const weekdays = days.values.map((d) => ({ key: "w" + d.ordinal, label: d.name }));
  const length = hoursPerDay * minutesPerHour * secondsPerMinute;
  if (![hoursPerDay, minutesPerHour, secondsPerMinute, length].every((n) => Number.isSafeInteger(n) && n > 0))
    throw Error("clock");
  const calendarKey = JSON.stringify([
    world,
    calendar.name,
    years.yearZero,
    years.firstWeekday,
    years.leapYear,
    days.daysPerYear,
    hoursPerDay,
    minutesPerHour,
    secondsPerMinute,
    weekdays,
    months.map((m) => [
      m.ordinal,
      m.name,
      m.days,
      m.leapDays,
      "intercalary" in m && m.intercalary,
      "startingWeekday" in m && m.startingWeekday,
    ]),
  ]);
  // Some calendars assign an intercalary month the preceding month's ordinal.
  const monthKey = (index: number) => {
    if (!months.length) return "year";
    const { ordinal } = months[index];
    const duplicate = months.slice(0, index).filter((m) => m.ordinal === ordinal).length;
    return "m" + ordinal + (duplicate ? "-" + duplicate : "");
  };
  // Use the effective year decomposed by the active clock. Its leap-year helper
  // may accept displayed years while componentsToTime uses a relative year.
  function isLeap(year: number) {
    const start = calendar.componentsToTime({ year, day: 0, hour: 0, minute: 0, second: 0 });
    return calendar.timeToComponents(start).leapYear ?? calendar.isLeapYear(year);
  }
  function listMonths(year: number) {
    if (!months.length) return [{ key: "year", label: calendar.name }];
    const leap = isLeap(year - years.yearZero);
    return months.flatMap((m, i) =>
      (leap ? (m.leapDays ?? m.days) : m.days) > 0 ? [{ key: monthKey(i), label: local(m.name) }] : [],
    );
  }
  function fromInstant(instant: number): Snapshot {
    if (!Number.isSafeInteger(Math.floor(instant))) throw Error("instant");
    const { year, month, dayOfMonth, day, dayOfWeek, hour, minute, second } = calendar.timeToComponents(instant);
    const weekday = Number.isInteger(dayOfWeek) && dayOfWeek >= 0 ? weekdays[dayOfWeek] : null;
    return {
      provider,
      calendarKey,
      instant,
      hoursPerDay,
      minutesPerHour,
      secondsPerMinute,
      date: { year: year + years.yearZero, monthKey: monthKey(month ?? 0), day: (dayOfMonth ?? day) + 1 },
      clock: { hour, minute, second },
      weekdayKey: weekday?.key ?? null,
    };
  }
  function toInstant({ date, clock }: Moment) {
    const year = date.year - years.yearZero;
    const index = months.length ? months.findIndex((_, i) => monthKey(i) === date.monthKey) : 0;
    if (
      index < 0 ||
      ![date.year, date.day, clock.hour, clock.minute].every(Number.isSafeInteger) ||
      !Number.isFinite(clock.second)
    )
      throw Error("date");
    const leap = isLeap(year);
    const offset = months.slice(0, index).reduce((n, m) => n + (leap ? (m.leapDays ?? m.days) : m.days), 0);
    const instant = calendar.componentsToTime({
      year,
      day: offset + date.day - 1,
      hour: clock.hour,
      minute: clock.minute,
      second: clock.second,
    });
    const check = fromInstant(instant);
    if (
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
    fromInstant,
    toInstant,
    listMonths,
    listWeekdays: () => weekdays.map((d) => ({ ...d, label: local(d.label) })),
    snapshot: () => {
      if (time.calendar !== calendar) throw Error("calendar");
      return fromInstant(time.worldTime);
    },
    shiftCivilDays(date: CivilDate, delta: number) {
      if (!Number.isSafeInteger(delta)) throw Error("delta");
      return fromInstant(toInstant({ date, clock: { hour: 0, minute: 0, second: 0 } }) + delta * length).date;
    },
  };
}
