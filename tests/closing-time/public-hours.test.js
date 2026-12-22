import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture, harness } from "./fixtures/calendar.js";
import { reconnect, tileStatus, allow } from "../../src/scripts/features/closing-time/runtime/access.js";
import { publicHours } from "../../src/scripts/features/closing-time/runtime/public-hours.js";
import { evaluate, nextChange, preview } from "../../src/scripts/features/closing-time/core/evaluate.ts";

test("after a weekly market closes, the next opening can be a full local week away", () => {
  for (const days of [7, 10]) {
    const { p, at, data, weekly } = fixture({ days });
    const shift = weekly();
    shift.weekdayKeys = [at(0).weekdayKey];
    const schedule = data("merchant", [shift]);
    assert.equal(preview(schedule, p, at(0)).length, days);
    assert.equal(nextChange(schedule, p, at(0, 18)).moment.instant, at(days, 9).instant);
  }
});

function setup(lang = "it") {
  const env = harness();
  const translations = JSON.parse(readFileSync(new URL("../../src/lang/" + lang + ".json", import.meta.url)));
  const localize = (key) => key.split(".").reduce((o, k) => o[k], translations);
  globalThis.game.i18n = {
    localize,
    format: (key, values) => localize(key).replace(/\{(\w+)\}/g, (_, name) => values[name]),
  };
  globalThis.game.user = { id: "customer", isGM: false };
  return env;
}

test("scheduled bank and linked vault share the same badge, reason and next verified change", async () => {
  const { actor, clock, at } = setup();
  const bank = actor("banker-qol");
  const vault = actor("vault");
  vault.flags["item-piles-qol"].bankVault = { bankerActorId: bank.id };
  assert.deepEqual(tileStatus(bank), {});
  await reconnect("foundry-native");
  try {
    clock.worldTime = at(0, 8, 59).instant;
    const closed = tileStatus(bank);
    assert.deepEqual(closed, {
      state: "closed",
      hours: "Chiuso",
      reason: "Fuori orario",
      next: "Apre alle 09:00",
      blocked: true,
    });
    assert.deepEqual(tileStatus(vault), closed);
    assert.deepEqual(tileStatus({ actor: bank }), closed);
    let notice;
    globalThis.ui.notifications.warn = (text) => (notice = text);
    assert.equal(allow(vault), false);
    assert.equal(notice, "Chiuso · Fuori orario · Apre alle 09:00");
    clock.worldTime = at(0, 9).instant;
    assert.deepEqual(tileStatus(vault), {
      state: "open",
      hours: "Aperto",
      reason: "In orario",
      next: "Chiude alle 18:00",
      blocked: false,
    });
    clock.worldTime = at(0, 18).instant;
    assert.equal(tileStatus(bank).next, "Apre il 2 Sun alle 09:00");
    delete vault.flags["item-piles-qol"].bankVault;
    assert.deepEqual(tileStatus(vault), {});
    bank.flags["item-piles-qol"].closingTime.enabled = false;
    assert.deepEqual(tileStatus(bank), {});
  } finally {
    await reconnect("off");
  }
});

test("show a public event without revealing its selector, ignore identical status changes and respect coverage", () => {
  const { p, at, data, weekly } = setup("en");
  p.capabilities = () => ({ visibility: "public", eventKinds: ["series"] });
  const selector = { kind: "series", id: "private-identifier" };
  const schedule = data("merchant", [weekly(), { id: "rule", kind: "event", effect: "closed", selector }]);
  const events = {
    span: { start: 0, end: at(2).instant },
    catalog: [{ selector, label: "Town fair" }],
    items: [{ seriesId: selector.id, eventId: "e", start: at(0, 10).instant, end: at(0, 12).instant }],
  };
  const now = at(0, 11);
  const decision = evaluate(schedule, p, now, events);
  assert.deepEqual(publicHours(schedule, p, now, events, decision), {
    reason: "Event · Town fair",
    next: "Opens at 12:00",
  });
  assert.equal(nextChange(schedule, p, at(0, 9), events).moment.instant, at(0, 10).instant);
  p.capabilities = () => ({ visibility: "gm", eventKinds: ["series"] });
  assert.equal(publicHours(schedule, p, now, events, decision).reason, "Special event");
  events.items[0].end = at(3).instant;
  assert.equal(nextChange(schedule, p, now, events), undefined);
  events.catalog = [];
  assert.equal(evaluate(schedule, p, now, events).status, "unavailable");
});

test("day exceptions override night hours, manual states and opt-outs never promise an opening", async () => {
  const { actor, clock, at, weekly } = setup();
  const merchant = actor("merchant");
  const config = merchant.flags["item-piles-qol"].closingTime;
  config.rules = [weekly(22, 4), { id: "maintenance", kind: "date", date: at(1).date, allDay: true, effect: "closed" }];
  clock.worldTime = at(0, 23).instant;
  await reconnect("foundry-native");
  try {
    assert.equal(tileStatus(merchant).next, "Chiude il 2 Sun alle 00:00");
    clock.worldTime = at(1, 1).instant;
    assert.equal(tileStatus(merchant).reason, "Orario speciale");
    config.override = "forceClosed";
    assert.equal(tileStatus(merchant).next, undefined);
    config.override = "forceOpen";
    merchant.flags["item-piles"].data.openTimes = { status: "closed" };
    assert.equal(tileStatus(merchant).state, "closed");
    assert.equal(tileStatus(merchant).next, undefined);
  } finally {
    await reconnect("off");
  }
  assert.deepEqual(tileStatus(merchant), {});
});
