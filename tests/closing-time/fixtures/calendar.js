import { nativeClock } from "../../../src/scripts/features/closing-time/integrations/foundry-native/clock.ts";
export function fixture({ days = 5, hours = 24, minutes = 60, seconds = 60 } = {}) {
  const length = hours * minutes * seconds;
  const yearZero = 1492;
  const clock = {
    worldTime: 0,
    calendar: {
      name: "Islands",
      years: { yearZero, firstWeekday: 0, leapYear: { leapStart: 0, leapInterval: 2 } },
      days: {
        values: Array.from({ length: days }, (_, i) => ({ ordinal: i + 1, name: "W" + i })),
        hoursPerDay: hours,
        minutesPerHour: minutes,
        secondsPerMinute: seconds,
        daysPerYear: 30,
      },
      months: {
        values: [
          { ordinal: 1, name: "Sun", days: 15 },
          { ordinal: 2, name: "Festival", days: 0, leapDays: 1 },
          { ordinal: 3, name: "Moon", days: 15 },
        ],
      },
      isLeapYear(y) {
        return y % 2 === 0;
      },
      componentsToTime(c) {
        return (
          (30 * c.year + Math.ceil(c.year / 2) + c.day) * length + ((c.hour * minutes + c.minute) * seconds + c.second)
        );
      },
      timeToComponents(t) {
        const n = Math.floor(t / length);
        let year = Math.floor(n / 61) * 2;
        let day = n - (61 * year) / 2;
        if (day >= 31) {
          year++;
          day -= 31;
        }
        const last = this.isLeapYear(year) ? 16 : 15;
        const month = day < 15 ? 0 : day >= last ? 2 : 1;
        const count = t - n * length;
        return {
          year,
          day,
          month,
          dayOfMonth: day - [0, 15, last][month],
          dayOfWeek: ((n % days) + days) % days,
          hour: Math.floor(count / (minutes * seconds)),
          minute: Math.floor(count / seconds) % minutes,
          second: count % seconds,
        };
      },
    },
  };
  const p = {
    ...nativeClock(clock, "world"),
    id: "foundry-native",
    capabilities: () => ({ eventKinds: [], visibility: "none", dates: true, weekdays: true }),
    isActive: () => true,
  };
  const at = (d, h = 0, m = 0) => p.fromInstant(d * length + (h * minutes + m) * seconds);
  const data = (family = "merchant", rules = [weekly()]) => ({
    schemaVersion: 1,
    revision: 0,
    enabled: true,
    family,
    binding: { provider: p.id, calendarKey: at(0).calendarKey },
    defaultState: "closed",
    override: "auto",
    hideTokenWhenClosed: false,
    rules,
  });
  function weekly(start = 9, end = 18) {
    return {
      kind: "weekly",
      id: "day",
      effect: "open",
      weekdayKeys: p.listWeekdays().map((d) => d.key),
      windows: [{ start: [start, 0], end: [end, 0] }],
    };
  }
  return { clock, p, at, data, weekly, length };
}
export function harness() {
  const f = fixture();
  const hooks = new Map();
  const users = new Map();
  const user = { id: "gm", isGM: true, active: true };
  users.set(user.id, user);
  users.activeGM = user;
  globalThis.game = {
    time: f.clock,
    world: { id: "world" },
    user,
    users,
    actors: new Map(),
    modules: new Map(),
    i18n: { localize: (k) => k },
  };
  globalThis.ui = { notifications: { warn() {} } };
  globalThis.Hooks = {
    on(name, fn) {
      if (!hooks.has(name)) hooks.set(name, new Set());
      hooks.get(name).add(fn);
      return fn;
    },
    off(name, fn) {
      hooks.get(name)?.delete(fn);
    },
    call(name, ...args) {
      for (const fn of hooks.get(name) ?? []) if (fn(...args) === false) return false;
      return true;
    },
    callAll(name, ...args) {
      this.call(name, ...args);
    },
  };
  globalThis.fromUuidSync = (uuid) => globalThis.game.actors.get(uuid.split(".")[1]);
  let writes = 0;
  function actor(type, id = type) {
    const flags = {
      "item-piles": { data: { type, enabled: true } },
      "item-piles-qol": { closingTime: f.data(type.replace("-qol", "")) },
    };
    const doc = {
      documentName: "Actor",
      id,
      uuid: "Actor." + id,
      flags,
      getFlag: (scope, key) => flags[scope]?.[key],
      setFlag: (scope, key, value) => {
        writes++;
        flags[scope][key] = value;
      },
      isOwner: true,
      testUserPermission: (u) => u.isGM,
    };
    globalThis.game.actors.set(id, doc);
    return doc;
  }
  return { ...f, hooks, actor, user, users, writes: () => writes };
}
