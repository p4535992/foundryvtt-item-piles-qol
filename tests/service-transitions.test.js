import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { MODULE_ID } from "../src/scripts/constants.ts";
import { transitionService } from "../src/scripts/features/pile-windows/transition.js";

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
        actors: [actor],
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
                  form: { elements: { service: { value: actor.uuid }, copyMissing: { checked: false } } },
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

test("players cannot start a service transition directly", async (t) => {
  const prior = globalThis.game;
  globalThis.game = { user: { isGM: false } };
  t.after(() => {
    globalThis.game = prior;
  });
  assert.equal(await transitionService("banker", true), false);
});
