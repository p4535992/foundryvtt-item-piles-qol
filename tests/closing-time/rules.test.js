import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/calendar.js";
import market from "./fixtures/night-market.json" with { type: "json" };
import eclipse from "./fixtures/eclipse.json" with { type: "json" };
import { evaluate, preview, nextChange } from "../../src/scripts/features/closing-time/core/evaluate.ts";
import { validate } from "../../src/scripts/features/closing-time/core/rules.ts";
import { EventCache, readEvents } from "../../src/scripts/features/closing-time/runtime/events.ts";
import { transition } from "../../src/scripts/features/closing-time/core/transitions.ts";
import { setImmediate } from "node:timers/promises";

test("Always Open suspends the full schedule without overwriting shifts or the previous override", () => {
  const { p, at, data } = fixture();
  const schedule = data();
  const saved = structuredClone(schedule);
  assert.equal(evaluate(schedule, p, at(0, 7)).status, "closed");
  schedule.alwaysOpen = true;
  assert.equal(evaluate(schedule, p, at(0, 7)).status, "open");
  assert.equal(nextChange(schedule, p, at(0, 7)), undefined);
  assert.ok(preview(schedule, p, at(0)).every((day) => day.entries.every((e) => e.decision.status === "open")));
  schedule.alwaysOpen = false;
  assert.deepEqual(schedule, { ...saved, alwaysOpen: false });
  assert.equal(evaluate(schedule, p, at(0, 7)).status, "closed");
  assert.equal(nextChange(schedule, p, at(0, 7)).moment.clock.hour, 9);
  schedule.override = "forceClosed";
  schedule.alwaysOpen = true;
  assert.equal(evaluate(schedule, p, at(0, 12)).status, "open");
  schedule.alwaysOpen = false;
  assert.equal(evaluate(schedule, p, at(0, 12)).status, "closed");
  assert.throws(() => validate({ ...schedule, alwaysOpen: "false" }, p, at(0)), /invalid/);
});

test("CT05 CT07 example market, maintenance during fair and winter closure across years", () => {
  const { p, at } = fixture();
  // Map the example calendar to the short synthetic years before accepting it.
  const draft = structuredClone(market);
  const [monday, night, fair, maintenance, winter] = draft.rules;
  const events = {
    span: { start: 0, end: at(35).instant },
    catalog: [{ selector: fair.selector }],
    items: [{ seriesId: fair.selector.id, start: at(6).instant, end: at(34).instant }],
  };
  p.capabilities = () => ({ eventKinds: ["series"] });
  assert.throws(() => validate(draft, p, at(0), events.catalog), /remap/);
  draft.binding = { provider: p.id, calendarKey: at(0).calendarKey };
  monday.weekdayKeys = ["w1"];
  night.weekdayKeys = ["w5"];
  maintenance.date.monthKey = "m1";
  winter.start.date = at(29).date;
  winter.end.date = at(33).date;
  assert.deepEqual(
    [at(0, 13), at(0, 14), at(5, 3, 59), at(6, 10), at(29, 15, 59), at(29, 16), at(33, 8, 59), at(33, 9)].map(
      (t) => evaluate(draft, p, t, events).winningRuleId,
    ),
    [undefined, "monday", "night-market", "maintenance", "annual-fair", "winter-break", "winter-break", "annual-fair"],
  );
});
test("CT04 N03 half-open boundaries without catalog", () => {
  const { p, at, data } = fixture();
  assert.deepEqual(
    [[8, 59], [9], [17, 59], [18]].map((args) => evaluate(data(), p, at(0, ...args)).status),
    ["closed", "open", "open", "closed"],
  );
});
test("CT05 split, overnight and date exception", () => {
  const { p, at, data, weekly } = fixture();
  const day = weekly(9, 12);
  day.weekdayKeys = ["w1"];
  day.windows.push({ start: [14, 0], end: [18, 0] });
  const night = { ...weekly(22, 4), id: "night", weekdayKeys: ["w5"] };
  const d = data("merchant", [day, night]);
  assert.deepEqual(
    [at(0, 13), at(0, 14), at(5, 3, 59), at(5, 4)].map((t) => evaluate(d, p, t).status),
    ["closed", "open", "open", "closed"],
  );
  d.rules.push({ kind: "date", date: at(5).date, allDay: true, id: "stop", effect: "closed" });
  assert.equal(evaluate(d, p, at(5, 1)).winningRuleId, "stop");
});
test("CT06 N02 five days, festival month, custom units, reversible preview", () => {
  const { p, at, data, clock } = fixture({ hours: 20, minutes: 40, seconds: 10 });
  for (let d = -3; d < 74; d++) assert.equal(p.toInstant(at(d, 17, 32)), at(d, 17, 32).instant);
  assert.equal(p.shiftCivilDays(at(14).date, 1).monthKey, "m2");
  assert.equal(p.listMonths(1493).length, 2);
  const days = preview(data(), p, at(14));
  assert.equal(days.length, 7);
  assert.deepEqual(days[2].date, at(16).date);
  assert.equal(days[0].entries[2].moment.instant, at(14, 18).instant);
  assert.equal(clock.worldTime, 0);
  assert.throws(() => p.toInstant({ ...at(15), date: { ...at(15).date, day: 2 } }));
  const d = data();
  d.rules[0].windows[0].start = [9, 40];
  assert.throws(() => validate(d, p, at(0)));
});
test("CT07 date above event, tie closed, override and binding", () => {
  const { p, at, data } = fixture();
  p.capabilities = () => ({ eventKinds: ["event"] });
  const selector = { kind: "event", id: "e" };
  const events = {
    span: { start: 0, end: 500 },
    catalog: [{ selector }],
    items: [{ eventId: "e", start: 0, end: 500 }],
  };
  const date = { kind: "date", date: at(0).date, allDay: true, id: "d", effect: "closed" };
  const d = data("merchant", [
    { kind: "event", id: "fair", effect: "open", selector },
    date,
    { ...date, id: "a", effect: "open" },
  ]);
  assert.equal(evaluate(d, p, at(0), events).winningRuleId, "d");
  assert.equal(evaluate(d, p, at(0), events).conflicts.length, 2);
  d.override = "forceOpen";
  assert.equal(evaluate(d, p, at(0), events).status, "open");
  d.binding.calendarKey = "other";
  assert.equal(evaluate(d, p, at(0), events).status, "unavailable");
});
test("CT08 CT09 shared reads, changed series at fixed time, private and deleted events", async () => {
  const { p, at, data } = fixture();
  const { selector } = eclipse;
  const catalog = [selector, { kind: "series", id: "demo-fair" }, { kind: "category", id: "holiday" }].map(
    (selector) => ({ selector, label: "Same title" }),
  );
  const d = data("container", [eclipse]);
  p.capabilities = () => ({ eventKinds: ["occurrence", "series", "category"] });
  p.listSelectors = async () => catalog;
  let calls = 0,
    key = "eclipse-02";
  p.occurrences = async () => {
    calls++;
    return Array(2).fill({
      start: at(-1, 23).instant,
      end: at(0, 1).instant,
      eventId: "demo-eclipse",
      occurrenceKey: key,
      seriesId: "demo-fair",
      categoryIds: ["holiday"],
    });
  };
  const cache = new EventCache();
  const get = () => cache.get(p, at(0), "gm", () => {});
  get();
  get();
  await setImmediate();
  assert.equal(calls, 1);
  assert.equal(get().items.length, 1);
  assert.equal(evaluate(d, p, at(0), get()).status, "closed");
  key = "eclipse-03";
  cache.clear();
  get();
  await setImmediate();
  assert.equal(evaluate(d, p, at(0), get()).status, "open");
  d.rules.push({ kind: "event", id: "holiday", effect: "closed", selector: catalog[2].selector });
  d.rules[0].selector = catalog[1].selector;
  assert.equal(evaluate(d, p, at(0), get()).status, "open");
  assert.equal(evaluate(d, p, at(0), { ...get(), catalog: [] }).status, "unavailable");
  p.occurrences = async () => {
    throw Error("private");
  };
  await assert.rejects(readEvents(p, get().span, new AbortController().signal));
  assert.equal(evaluate(data(), p, at(0, 10)).status, "open");
});
test("CT16 N05 jump, duplicate, rewind and reload are pure", () => {
  const { p, at, data } = fixture();
  const config = data();
  const before = JSON.stringify(config);
  const result = [at(0, 9), at(0, 18), at(600, 12), at(600, 12), at(0, 8)].map((t) =>
    evaluate(structuredClone(config), p, t),
  );
  assert.deepEqual(
    result.map((d) => d.status),
    ["open", "closed", "open", "open", "closed"],
  );
  assert.equal(transition("x", result[2], result[3], at(600, 12), "time", 1), undefined);
  assert.equal(transition("x", result[0], result[1], at(0, 18), "time", 1).boundaryInstant, at(0, 18).instant);
  assert.equal(JSON.stringify(config), before);
});
