import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { harness } from "./fixtures/calendar.js";
import { Controller } from "../../src/scripts/features/closing-time/runtime/controller.ts";
import { providerRegistry, extendRegistry } from "../../src/scripts/features/closing-time/integrations/registry.ts";
import { diagnose } from "../../src/scripts/features/closing-time/integrations/requirements.ts";
import { evaluate } from "../../src/scripts/features/closing-time/core/evaluate.ts";

function scenario() {
  const h = harness();
  const count = { made: 0, active: 0, max: 0, listeners: 0, disposed: 0, ticks: 0 };
  const definition = (id, options = {}) => ({
    labelKey: id,
    requires: [],
    optional: [],
    check: () => ({ ok: true }),
    async create(signal, status) {
      count.made++;
      count.active++;
      count.max = Math.max(count.max, count.active);
      await options.wait;
      const snapshot = () => ({ ...h.p.snapshot(), provider: id });
      return {
        ...h.p,
        ...status,
        id,
        snapshot,
        async probe() {
          if (options.fail) throw Error();
          return { ok: true };
        },
        subscribe(callback) {
          count.listeners++;
          const listener = globalThis.Hooks.on("updateWorldTime", () => callback("time"));
          options.late = listener;
          return () => {
            count.listeners--;
            globalThis.Hooks.off("updateWorldTime", listener);
          };
        },
        async dispose() {
          await setImmediate();
          count.active--;
          count.disposed++;
        },
      };
    },
  });
  const make = (defs) =>
    new Controller((reason) => {
      if (reason === "time") count.ticks++;
    }, defs);
  return { ...h, definition, make, count };
}
const status = (s) => [s.isActivable(), s.isEnabled(), s.isActive()];
test("P01 P07 CT02 CT04 contract, including all synthetic provider identities", async () => {
  for (const id of [...Object.keys(providerRegistry), "item-piles-native"]) {
    const { make, count, definition, clock, at, data } = scenario();
    const options = {};
    const main = definition(id, options);
    const c = make({ [id]: main, b: definition("b"), c: definition("c") });
    const s = c.status(id);
    assert.deepEqual(status(s), [true, false, false]);
    assert.equal(count.made, 0);
    const pending = c.select(id);
    assert.deepEqual(status(s), [true, true, false]);
    await pending;
    assert.deepEqual(status(s), [true, true, true]);
    assert.deepEqual(status(c.current), status(s));
    assert.equal(count.made, 1);
    assert.equal(count.listeners, 1);
    for (const family of ["merchant", "container", "banker", "auctioneer"]) {
      const d = data(family);
      d.binding.provider = id;
      for (const [h, m, state] of [
        [8, 59, "closed"],
        [9, 0, "open"],
        [17, 59, "open"],
        [18, 0, "closed"],
      ]) {
        clock.worldTime = at(0, h, m).instant;
        assert.equal(evaluate(d, c.current, c.current.snapshot()).status, state);
      }
    }
    main.requires = [{ anyOf: [{ moduleId: "x" }] }];
    await c.select(id);
    assert.deepEqual(status(s), [false, true, false]);
    await c.select("off");
    assert.deepEqual(status(s), [false, false, false]);
    main.requires = [];
    options.fail = true;
    await c.select(id);
    assert.deepEqual(status(s), [false, true, false]);
    assert.equal(s.diagnose().reason, "probe-failed");
    options.fail = false;
    await c.select(id);
    assert.equal(s.isActive(), true);
    await c.select("off");
    assert.equal(count.disposed, count.made);
    assert.equal(count.listeners, 0);
    assert.equal(count.max, 1);
  }
});
test("P02 P03 P04 mandatory alternatives, optional feature, recovery without fallback", async () => {
  const { definition, make } = scenario();
  const a = definition("a");
  a.requires = [
    { anyOf: [{ moduleId: "a", minimum: "2", maximum: "3" }] },
    { anyOf: [{ moduleId: "b" }, { moduleId: "c" }] },
  ];
  a.optional = [{ moduleId: "optional" }];
  const c = make({ a, b: definition("b") });
  const modules = globalThis.game.modules;
  assert.equal(diagnose(a).reason, "missing");
  modules.set("a", { active: false });
  assert.equal(diagnose(a).reason, "inactive");
  modules.set("a", { active: true, version: "1" });
  assert.equal(diagnose(a).reason, "incompatible");
  modules.get("a").version = "2.1";
  assert.equal(diagnose(a).reason, "missing");
  for (const key of ["b", "c"]) {
    modules.set(key, { active: true });
    await c.select("a");
    assert.equal(c.current.id, "a");
    modules.delete(key);
    await c.select(c.selected);
    assert.equal(c.selected, "a");
    assert.equal(c.current, null);
  }
  modules.set("b", { active: true });
  globalThis.game.system = { id: "pf2e", version: "6.0" };
  modules.get("b").relationships = {
    systems: new Set([{ id: "dnd5e", compatibility: { minimum: "5", maximum: "6.2" } }]),
  };
  assert.equal(c.status("a").isActivable(), false);
  assert.equal(diagnose(a).reason, "unsupported-system");
  globalThis.game.system.id = "dnd5e";
  assert.equal(c.status("a").isActivable(), true);
  globalThis.game.system.version = "6.3";
  assert.equal(diagnose(a).reason, "incompatible");
  modules.get("b").relationships.systems.clear();
  a.check = () => ({ ok: false, reason: "api-unavailable" });
  assert.equal(diagnose(a).reason, "api-unavailable");
});
test("P04 late module readiness retries only the current selection and releases every waiting hook", async () => {
  const { definition, make, count, hooks } = scenario();
  const a = definition("a");
  let ready = false;
  a.check = () => (ready ? { ok: true } : { ok: false, reason: "not-ready" });
  a.readyHooks = ["ready-a"];
  const c = make({ a });
  await c.select("a");
  assert.equal(count.made, 0);
  assert.equal(hooks.get("ready-a").size, 1);
  await c.select("off");
  assert.equal(hooks.get("ready-a").size, 0);
  await c.select("a");
  ready = true;
  globalThis.Hooks.call("ready-a");
  await setImmediate();
  assert.equal(c.current.id, "a");
  assert.equal(hooks.get("ready-a").size, 0);
  assert.equal(count.made, 1);
  await c.select("off");
  assert.equal(count.listeners, 0);
});
test("P05 CT03 N04 serialize late creation, A to B to off to A", async () => {
  const { definition, make, count } = scenario();
  const { promise, resolve } = Promise.withResolvers();
  const options = { wait: promise };
  const registry = extendRegistry({ b: definition("b") }, "a", definition("a", options));
  assert.throws(() => extendRegistry(registry, "a", definition("a")));
  assert.throws(() => extendRegistry(registry, "off", definition("off")));
  const c = make(registry);
  assert.equal(c.catalog().length, 2);
  const first = c.select("a");
  await setImmediate();
  const second = c.select("b");
  resolve();
  await Promise.all([first, second]);
  assert.equal(c.current.id, "b");
  globalThis.Hooks.call("updateWorldTime");
  assert.equal(count.ticks, 1);
  await c.select("off");
  await c.select("a");
  const stale = options.late;
  await c.select("b");
  stale();
  await c.select("off");
  await c.select("a");
  globalThis.Hooks.call("updateWorldTime");
  assert.equal(count.ticks, 2);
  await c.select("constructor");
  assert.equal(c.current, null);
  assert.equal(count.max, 1);
  assert.equal(count.listeners, 0);
});
test("P06 Item Piles alone or with merchant status does not provide a calendar", async () => {
  const { make, definition } = scenario();
  globalThis.game.modules.set("item-piles", { active: true });
  const c = make(providerRegistry);
  await c.select("item-piles-native");
  assert.equal(c.current, null);
  globalThis.game.itempiles = { API: { isMerchantClosed: () => true } };
  assert.equal(c.status(c.selected).isActivable(), false);
  const future = make(extendRegistry(providerRegistry, "item-piles-native", definition("item-piles-native")));
  await future.select("item-piles-native");
  assert.equal(future.current.id, "item-piles-native");
  await future.select("foundry-native");
  assert.equal(future.current.id, "foundry-native");
  await future.select("off");
});
test("CT01 CT02 production descriptors stay inactive when absent", async () => {
  const { make, count } = scenario();
  const c = make(providerRegistry);
  await c.select("off");
  for (const { id, isActivable } of c.catalog()) {
    assert.equal(isActivable(), id === "foundry-native");
    if (id !== "foundry-native") {
      await c.select(id);
      assert.equal(c.current, null);
    }
  }
  assert.equal(count.made, 0);
  assert.equal(globalThis.Hooks.call("updateWorldTime"), true);
});
