import test from "node:test";
import assert from "node:assert/strict";
import { harness } from "./fixtures/calendar.js";
import { Controller } from "../../src/scripts/features/closing-time/runtime/controller.ts";
import { evaluate } from "../../src/scripts/features/closing-time/core/evaluate.ts";
import { coverage, readEvents } from "../../src/scripts/features/closing-time/runtime/events.ts";

function external() {
  const { clock, p, ...rest } = harness();
  const { game } = globalThis;
  globalThis.CONFIG = { time: { worldCalendarClass: clock.calendar.constructor } };
  for (const [id, version] of Object.entries({
    "foundryvtt-simple-calendar-reborn": "2.6.1",
    "simple-timekeeping": "3.1.0",
    "3ds-atlas": "1.8.0",
    calendaria: "1.4.14",
  }))
    game.modules.set(id, { active: false, version });
  const api = {
    getCurrentCalendar: () => ({
      id: "demo",
      name: "Cycle",
      leapYear: { rule: 1 },
      year: { yearZero: 1492 },
      noteCategories: [{ name: "Festival" }],
    }),
    getAllMonths: () =>
      clock.calendar.months.values.map((m) => ({
        name: m.name,
        numberOfDays: m.days,
        numberOfLeapYearDays: m.leapDays,
      })),
    getAllWeekdays: () => clock.calendar.days.values,
    getTimeConfiguration: () => ({ hoursInDay: 24, minutesInHour: 60, secondsInMinute: 60 }),
    timestamp: () => clock.worldTime + rest.length,
    timestampToDate: (t) => {
      const c = clock.calendar.timeToComponents(t);
      return { ...c, year: c.year + 1492, day: c.dayOfMonth, dayOfTheWeek: c.dayOfWeek };
    },
    dateToTimestamp: (d) =>
      p.toInstant({
        date: { year: d.year, monthKey: "m" + (d.month + 1), day: d.day + 1 },
        clock: { hour: d.hour, minute: d.minute, second: d.seconds },
      }),
    timestampPlusInterval: (t, { day }) => t + day * rest.length,
    getNotes: () => [],
    getNotesForDay: () => [],
  };
  globalThis.SimpleCalendar = { api };
  const cal = {
    getActiveCalendar: () => ({ name: "Islands" }),
    getAllCalendarMetadata: () => [{ isActive: true, id: "demo" }],
    getCurrentDateTime: () => {
      const c = api.timestampToDate(clock.worldTime);
      return { ...c, month: c.month + 1, day: c.day + 1 };
    },
    dateToTimestamp: (d) => api.dateToTimestamp({ ...d, month: d.month - 1, day: d.day - 1, seconds: 0 }),
    getAllNotes: () => [],
    getNoteOccurrencesInRange: () => [],
    getPresets: () => [{ id: "festival", label: "Festival" }],
  };
  globalThis.CALENDARIA = { api: cal };
  return { ...rest, game, clock, api, cal };
}
test("CT02 CT04 N04 production wrappers use only the selected source and release hooks", async () => {
  const { game, clock, at, hooks, data } = external();
  const installed = ["simple-timekeeping", "calendaria", "foundryvtt-simple-calendar-reborn"];
  let ticks = 0;
  const c = new Controller((reason) => {
    if (reason === "time") ticks++;
  });
  for (const id of [...installed, "foundry-native"]) {
    for (const name of installed) game.modules.get(name).active = name === id;
    game.modules.get("3ds-atlas").active = true;
    const key = id.replace("foundryvtt-", "");
    await c.select(key);
    assert.equal(c.current?.id, key);
    const p = c.current;
    for (const [h, m, state] of [
      [8, 59, "closed"],
      [9, 0, "open"],
      [17, 59, "open"],
      [18, 0, "closed"],
    ]) {
      clock.worldTime = at(0, h, m).instant;
      const now = p.snapshot();
      assert.equal(p.toInstant(now), now.instant);
      for (const family of ["merchant", "container", "banker", "auctioneer"]) {
        const d = data(family);
        d.binding = { provider: key, calendarKey: now.calendarKey };
        assert.equal(evaluate(d, p, now).status, state);
        d.rules = [{ id: "today", kind: "date", date: now.date, allDay: true, effect: "open" }];
        assert.equal(evaluate(d, p, now).status, "open");
        const tomorrow = p.shiftCivilDays(now.date, 1);
        assert.equal(evaluate(d, p, p.fromInstant(p.toInstant({ date: tomorrow, clock: now.clock }))).status, "closed");
      }
    }
    globalThis.Hooks.call(id.includes("reborn") ? "simple-calendar-date-time-change" : "updateWorldTime");
  }
  assert.equal(ticks, 4);
  await c.select("off");
  for (const set of hooks.values()) assert.equal(set.size, 0);
});
function verifyPublicEvent(p, events) {
  const { start, end } = events.items[0];
  for (const family of ["merchant", "container", "banker", "auctioneer"]) {
    for (const { selector } of events.catalog) {
      const { provider, calendarKey } = p.snapshot();
      const service = {
        schemaVersion: 1,
        revision: 1,
        enabled: true,
        family,
        binding: { provider, calendarKey },
        defaultState: "closed",
        override: "auto",
        hideTokenWhenClosed: false,
        rules: [{ id: "public", effect: "open", kind: "event", selector }],
      };
      assert.deepEqual(
        [start - 1, start, end - 1, end].map((t) => evaluate(service, p, p.fromInstant(t), events).status),
        ["closed", "open", "open", "closed"],
      );
      assert.equal(evaluate(service, p, p.fromInstant(start), { ...events, catalog: [] }).status, "unavailable");
    }
  }
}
test("CT03 two active world calendar owners conflict, installation alone does not", async () => {
  const { game, cal } = external();
  for (const id of ["calendaria", "3ds-atlas", "simple-timekeeping"]) game.modules.get(id).active = true;
  const c = new Controller(() => {});
  for (const id of ["foundry-native", "calendaria", "simple-timekeeping"]) {
    await c.select(id);
    assert.equal(c.current, null);
    assert.equal(c.status(id).diagnose().reason, "conflict");
  }
  cal.getActiveCalendar = () => null;
  const expected = globalThis.CONFIG.time.worldCalendarClass;
  globalThis.CONFIG.time.worldCalendarClass = class OtherCalendar {};
  assert.equal(c.status("foundry-native").diagnose().reason, "conflict");
  globalThis.CONFIG.time.worldCalendarClass = expected;
  await c.select("simple-timekeeping");
  assert.equal(c.current.id, "simple-timekeeping");
  await c.select("off");
});
test("CT08 CT09 Reborn publishes only shared notes and uses public recurrence expansion", async () => {
  const { api, game } = external();
  const id = "foundryvtt-simple-calendar-reborn";
  game.modules.get(id).active = true;
  const startDate = { year: 1492, month: 0, day: 1, hour: 0, minute: 0, seconds: 0 };
  const note = {
    id: "e",
    name: "F",
    ownership: { default: 2 },
    flags: {
      [id]: {
        noteData: {
          calendarId: "demo",
          repeats: 1,
          startDate,
          endDate: { ...startDate, hour: 3 },
          allDay: false,
          categories: ["Festival"],
        },
      },
    },
  };
  api.getNotes = () => [note, { ...note, id: "private", ownership: { default: 0 } }];
  api.getNotesForDay = (_y, _m, d) => (d === 1 ? [note] : []);
  const c = new Controller(() => {});
  await c.select("simple-calendar-reborn");
  const p = c.current;
  const events = await readEvents(p, coverage(p, p.snapshot()), c.signal);
  assert.deepEqual(
    events.catalog.map((e) => e.selector.id),
    ["e", "Festival"],
  );
  assert.equal(events.items.length, 1);
  assert.equal(events.items[0].start, p.snapshot().instant);
  verifyPublicEvent(p, events);
  game.modules.set("foundryvtt-simple-calendar", { active: true, version: "2.4.18" });
  assert.equal(p.diagnose().reason, "conflict");
  await c.select("off");
});
test("CT08 Calendaria one-based date, visible note, preset, overnight and deletion", async () => {
  const { cal, game, at } = external();
  for (const id of ["calendaria", "3ds-atlas"]) game.modules.get(id).active = true;
  const startDate = { year: 1492, month: 1, day: 1, hour: 22, minute: 0 };
  const entry = {
    id: "note",
    visible: true,
    calendarId: "demo",
    name: "Demo",
    flagData: {
      visibility: "visible",
      startDate,
      endDate: { ...startDate, day: 2, hour: 4 },
      categories: ["festival"],
      repeat: "never",
    },
  };
  cal.getAllNotes = () => [entry, { ...entry, id: "secret", flagData: { ...entry.flagData, visibility: "secret" } }];
  const c = new Controller(() => {});
  await c.select("calendaria");
  const p = c.current;
  const events = await readEvents(p, coverage(p, p.snapshot()), c.signal);
  assert.deepEqual(
    events.catalog.map((e) => e.selector.id),
    ["note", "festival"],
  );
  assert.equal(events.items[0].start, at(0, 22).instant);
  assert.equal(events.items[0].end, at(1, 4).instant);
  verifyPublicEvent(p, events);
  cal.getAllNotes = () => [];
  assert.deepEqual(await p.listSelectors(c.signal), []);
  await c.select("off");
});
