import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { MODULE_ID } from "../src/scripts/constants.ts";
import { nativeViews } from "../src/scripts/features/pile-windows/native-controls.js";
import { registerAliases } from "../src/scripts/features/common/service-board/variant.js";
import { transitionService } from "../src/scripts/features/pile-windows/transition.js";
import { directoryPanels, serviceFamily } from "../src/scripts/features/common/native-service.js";

test("native view defaults belong to the GM and temporary choices belong to one open window", (t) => {
  const dom = new JSDOM();
  const { document, Option, Event } = dom.window;
  const hooks = new Map();
  const settings = new Map();
  const apps = [];
  const game = {
    user: { isGM: false },
    itempiles: { API: { getActorFlagData: (actor) => actor.data } },
    settings: {
      register: (_id, key, spec) => settings.set(key, spec),
      get: (_id, key) => settings.get(key).value ?? settings.get(key).default,
    },
    i18n: { format: (key) => key },
  };
  for (const [key, value] of Object.entries({
    document,
    Option,
    game,
    Hooks: { on: (k, fn) => hooks.set(k, fn) },
    ui: { windows: apps },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() =>
      original ? Object.defineProperty(globalThis, key, original) : Reflect.deleteProperty(globalThis, key),
    );
  }
  t.after(() => dom.window.close());
  nativeViews.registerSettings();
  assert.deepEqual(
    [...settings.keys()],
    ["merchantDefaultView", "containerDefaultView", "pileDefaultView", "vaultDefaultView"],
  );
  for (const spec of settings.values())
    assert.deepEqual([spec.scope, spec.config, spec.default], ["world", false, "qol"]);
  game.user.isGM = true;
  nativeViews.activate();
  assert.ok([...settings.values()].every((spec) => spec.config));

  const makeWindow = (id) => {
    const element = document.createElement("article");
    element.innerHTML = '<header class="window-header"></header><main class="window-content"></main>';
    const actor = { data: { enabled: true, type: "merchant" } };
    const app = { id: "item-pile-merchant-" + id, element, merchant: actor };
    apps.push(app);
    hooks.get("renderApplication")(app);
    return app;
  };
  const pinned = makeWindow("first");
  const following = makeWindow("second");
  const select = pinned.element.querySelector("select");
  select.value = "qol";
  select.dispatchEvent(new Event("change"));
  const spec = settings.get("merchantDefaultView");
  spec.value = "standard";
  spec.onChange();
  hooks.get("renderApplication")(pinned);
  assert.equal(pinned.element.querySelectorAll("[data-qol-service]").length, 1);
  assert.equal(following.element.querySelector("[data-qol-service]"), null);
  assert.equal(following.element.querySelector("select").value, "default");
  hooks.get("closeApplication")(pinned);
  hooks.get("renderApplication")(pinned);
  assert.equal(select.value, "default");
  assert.equal(pinned.element.querySelector("[data-qol-service]"), null);
  select.value = "qol";
  select.dispatchEvent(new Event("change"));
  pinned.element.querySelector("[data-qol-service] button").click();
  assert.ok(pinned.element.classList.contains(MODULE_ID + "-compact-stock"));
  for (const entry of settings.values()) assert.ok(Object.hasOwn(entry.choices, "off"));
  spec.value = "off";
  spec.onChange();
  for (const app of apps) {
    assert.equal(app.element.querySelector("[data-qol-service], [data-qol-view]"), null);
    assert.equal(app.element.classList.contains(MODULE_ID + "-compact-stock"), false);
  }
  spec.value = "qol";
  spec.onChange();
  assert.equal(pinned.element.querySelector("select").value, "default");
  assert.ok(pinned.element.querySelector("[data-qol-service]"));
  registerAliases();
  for (const kind of ["merchant", "container"]) {
    const flags = {
      "item-piles": { data: { enabled: true, type: kind + "-qol", locked: true, sellPriceModifier: 0.75 } },
    };
    const update = { flags, prototypeToken: { flags: structuredClone(flags) } };
    const token = { flags: structuredClone(flags), delta: { flags: structuredClone(flags) } };
    hooks.get("preUpdateActor")(null, update);
    hooks.get("preUpdateToken")(null, token);
    for (const doc of [update, update.prototypeToken, token, token.delta]) {
      assert.deepEqual(doc.flags["item-piles"].data, {
        enabled: true,
        type: kind,
        locked: true,
        sellPriceModifier: 0.75,
      });
    }
    for (const doc of [update, token.delta]) assert.equal(doc.flags[MODULE_ID].service, kind + "-qol");
    const untouched = { flags: { "item-piles": { data: { type: kind } } } };
    hooks.get("preUpdateActor")(null, untouched);
    assert.equal(untouched.flags[MODULE_ID], undefined);
  }
});

test("the trade directory groups QoL services including workbenches", () => {
  assert.equal(directoryPanels.get(serviceFamily("workbench-qol")), "Workbenches");
  assert.equal(directoryPanels.get(serviceFamily("enchanter-qol")), "Enchanters");
  assert.equal(directoryPanels.get(serviceFamily("quartermaster-qol")), "GroupInventories");
  for (const [type, panel] of Object.entries({
    merchant: "Merchants",
    banker: "Banks",
    auctioneer: "Auctions",
    pile: "Loot",
    container: "Loot",
    vault: "Vaults",
  })) {
    assert.equal(directoryPanels.get(serviceFamily(type)), panel);
    const variant = type + "-qol";
    const separateProvider = ["banker", "auctioneer", "merchant", "container"].includes(type);
    assert.equal(directoryPanels.get(serviceFamily(variant)), separateProvider ? panel : undefined);
  }
  assert.equal(serviceFamily("workshop-qol"), "workshop-qol");
});

test("the four compendium scripts select the intended service and handle a disabled QoL module", async () => {
  const Script = Object.getPrototypeOf(async () => {}).constructor;
  for (const kind of ["banker", "auctioneer"]) {
    for (const toQoL of [true, false]) {
      const file = new URL(
        `../packs-src/service-transitions/${kind}-to-${toQoL ? "qol" : "official"}.json`,
        import.meta.url,
      );
      const macro = JSON.parse(await readFile(file, "utf8"));
      assert.equal(macro._key, "!macros!" + macro._id);
      const run = new Script("game", "ui", macro.command);
      const game = { modules: new Map() };
      const ui = { notifications: { warn: (message) => message } };
      assert.match(await run(game, ui), /Enable Item Piles QoL/);
      game.modules.set(MODULE_ID, { api: { convertService: (...args) => args } });
      assert.deepEqual(await run(game, ui), [kind, toQoL]);
    }
  }
});

test("the default macros change only the Item Piles type on the actor, prototype and matching tokens", async (t) => {
  const prior = { game: globalThis.game, foundry: globalThis.foundry, ui: globalThis.ui };
  t.after(() => Object.assign(globalThis, prior));
  const types = ["banker", "auctioneer"];
  for (const kind of types) {
    for (const toQoL of [true, false]) {
      const source = toQoL ? kind : kind + "-qol";
      const target = toQoL ? kind + "-qol" : kind;
      const privateFlags = { auctions: [{ uuid: "lot-Actor.bank-user", claimed: false }], bids: [{ price: "3gp" }] };
      const flags = {
        "item-piles": { data: { enabled: true, type: source, maxVaults: 3 } },
        [MODULE_ID]: privateFlags,
        item_piles_auctioneer: { ...privateFlags, unrelated: true },
        item_piles_bankers: { unrelated: true },
      };
      const actor = {
        documentName: "Actor",
        id: "bank",
        name: "Bank",
        uuid: "Actor.bank",
        flags,
        prototypeToken: { flags },
      };
      const token = {
        documentName: "Token",
        id: "placed",
        actorId: actor.id,
        actor,
        actorLink: false,
        flags,
        delta: { flags },
      };
      globalThis.game = {
        user: { isGM: true },
        actors: new Map([[actor.id, actor]]),
        scenes: [{ tokens: [token] }],
        modules: new Map(),
        i18n: { format: (key) => key },
      };
      const batches = [];
      globalThis.foundry = {
        utils: { escapeHTML: (s) => s },
        documents: {
          modifyBatch(ops) {
            batches.push(ops);
            return ops.map(() => [{}]);
          },
        },
        applications: {
          api: {
            DialogV2: {
              prompt: ({ ok }) =>
                ok.callback(null, {
                  form: { elements: { service: { value: "  " + actor.uuid + " " } } },
                }),
            },
          },
        },
      };
      globalThis.ui = { notifications: { info() {}, error: assert.fail } };
      assert.equal(await transitionService(kind, toQoL), true);
      assert.deepEqual(
        batches.flat().map((op) => op.updates[0]),
        [
          { _id: "placed", "flags.item-piles.data.type": target, "delta.flags.item-piles.data.type": target },
          { _id: "bank", "flags.item-piles.data.type": target, "prototypeToken.flags.item-piles.data.type": target },
        ],
      );
    }
  }
});

test("the macro rejects non-world UUIDs, missing actors, disabled piles and wrong services before writing", async (t) => {
  const prior = { game: globalThis.game, foundry: globalThis.foundry, ui: globalThis.ui };
  t.after(() => Object.assign(globalThis, prior));
  const actor = (id, type, enabled) => ({
    id,
    uuid: "Actor." + id,
    documentName: "Actor",
    name: id,
    flags: { "item-piles": { data: { type, enabled } } },
  });
  const wrong = actor("house", "auctioneer", true);
  const off = actor("off", "banker", false);
  globalThis.game = {
    user: { isGM: true },
    actors: new Map([
      [wrong.id, wrong],
      [off.id, off],
    ]),
    modules: new Map(),
    i18n: { format: (key, data) => data.error ?? key },
  };
  let value;
  const errors = [];
  globalThis.foundry = { utils: { escapeHTML: String }, applications: { api: { DialogV2: { prompt: () => value } } } };
  globalThis.ui = { notifications: { error: (message) => errors.push(message) } };
  for (const [uuid, reason] of [
    ["Scene.s.Token.t.Actor.off", "WorldActor"],
    ["Compendium.pack.actors.Actor.id", "WorldActor"],
    ["Item.id", "WorldActor"],
    ["Actor.house.Item.i", "WorldActor"],
    ["Actor.missing", "MissingActor"],
    [wrong.uuid, "WrongType"],
    [off.uuid, "WrongType"],
  ]) {
    value = uuid;
    assert.equal(await transitionService("banker", true), false);
    assert.equal(errors.pop(), MODULE_ID + ".Transition." + reason);
  }
});

test("previously imported merchant and container macros direct the GM to View without changing any actor", async (t) => {
  const prior = { game: globalThis.game, ui: globalThis.ui };
  t.after(() => Object.assign(globalThis, prior));
  const notices = [];
  globalThis.game = { user: { isGM: true }, i18n: { format: (key) => key } };
  globalThis.ui = { notifications: { info: (message) => notices.push(message) } };
  for (const kind of ["merchant", "container"]) {
    for (const direction of [true, false]) assert.equal(await transitionService(kind, direction), false);
  }
  assert.deepEqual(notices, Array(4).fill(MODULE_ID + ".Transition.UseView"));
});

test("players cannot start a service transition directly", async (t) => {
  const prior = globalThis.game;
  globalThis.game = { user: { isGM: false } };
  t.after(() => {
    globalThis.game = prior;
  });
  assert.equal(await transitionService("banker", true), false);
});
