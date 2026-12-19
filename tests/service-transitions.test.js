import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { MODULE_ID } from "../src/scripts/constants.ts";
import { transitionService } from "../src/scripts/features/pile-windows/transition.js";
import { serviceInterface } from "../src/scripts/features/pile-windows/native-service.js";

test("the eight compendium scripts select the intended service and handle a disabled QoL module", async () => {
  const Script = Object.getPrototypeOf(async () => {}).constructor;
  for (const kind of ["banker", "auctioneer", "merchant", "container"]) {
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

test("native service transitions change only the world actor interface, including for matching synthetic actors", async (t) => {
  const prior = { game: globalThis.game, foundry: globalThis.foundry, ui: globalThis.ui };
  t.after(() => Object.assign(globalThis, prior));
  for (const kind of ["merchant", "container"]) {
    const data = { type: kind, enabled: true, locked: false, buyPriceModifier: 1.25 };
    const actor = {
      id: "native",
      uuid: "Actor.native",
      documentName: "Actor",
      name: kind,
      flags: { "item-piles": { data }, [MODULE_ID]: { other: true } },
      setFlag(scope, key, value) {
        this.flags[scope][key] = value;
      },
      unsetFlag(scope, key) {
        delete this.flags[scope][key];
      },
    };
    const start = structuredClone(actor.flags);
    const synthetic = { id: actor.id, isToken: true, flags: { "item-piles": { data } } };
    globalThis.game = { user: { isGM: true }, actors: new Map([[actor.id, actor]]), i18n: { format: (key) => key } };
    globalThis.foundry = {
      utils: { escapeHTML: String },
      applications: { api: { DialogV2: { prompt: () => actor.uuid } } },
    };
    globalThis.ui = { notifications: { info() {}, error() {} } };
    assert.equal(await transitionService(kind, true), true);
    assert.equal(serviceInterface(synthetic), kind + "-qol");
    assert.equal(serviceInterface(synthetic, { type: "pile", enabled: true }), "pile");
    assert.equal(serviceInterface(synthetic, { type: kind, enabled: false }), kind);
    assert.equal(await transitionService(kind, true), false);
    assert.deepEqual(actor.flags, { ...start, [MODULE_ID]: { other: true, serviceInterface: kind + "-qol" } });
    assert.equal(await transitionService(kind, false), true);
    assert.equal(serviceInterface(synthetic), kind);
    assert.deepEqual(actor.flags, start);
  }
});

test("players cannot start a service transition directly", async (t) => {
  const prior = globalThis.game;
  globalThis.game = { user: { isGM: false } };
  t.after(() => {
    globalThis.game = prior;
  });
  assert.equal(await transitionService("banker", true), false);
});
