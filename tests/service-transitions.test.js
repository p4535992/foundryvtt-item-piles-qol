import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { MODULE_ID } from "../src/scripts/constants.ts";
import { auctionTransition } from "../src/scripts/features/auctioneer/transition.js";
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

test("move only the selected houses' records between providers in either direction", (t) => {
  const native = "item_piles_auctioneer";
  const houses = [
    { id: "bank", uuid: "Actor.bank" },
    { id: "bank", uuid: "Scene.scene.Token.token.Actor.bank" },
  ];
  const lot = { id: "lot", uuid: "lot-Actor.bank-owner", quantity: 3, claimed: true };
  const bid = { id: "bid", auctionUuid: lot.uuid, price: "5gp", claimed: false };
  const buyout = {
    id: "buy",
    auctionUuid: "lot-Scene.scene.Token.token.Actor.bank-owner",
    price: "9gp",
    claimed: true,
  };
  const other = { id: "lot", uuid: "lot-Actor.bank2-owner", claimed: false };
  const flags = {
    [MODULE_ID]: {
      auctions: [lot, other],
      bids: [bid],
      buyouts: [buyout],
      "user-auctioneer": { bank: "Actor.me" },
      extra: 17,
    },
    [native]: { bids: [structuredClone(bid)] },
  };
  const before = structuredClone(flags);
  const prior = globalThis.foundry;
  globalThis.foundry = { utils: { equals: isDeepStrictEqual } };
  t.after(() => {
    globalThis.foundry = prior;
  });
  const patch = auctionTransition(flags, houses, false);
  assert.deepEqual(flags, before);
  assert.deepEqual(patch, {
    [`flags.${native}.auctions`]: [lot],
    [`flags.${MODULE_ID}.auctions`]: [other],
    [`flags.${native}.bids`]: [bid],
    [`flags.${MODULE_ID}.bids`]: [],
    [`flags.${native}.buyouts`]: [buyout],
    [`flags.${MODULE_ID}.buyouts`]: [],
    [`flags.${native}.user-auctioneer.bank`]: "Actor.me",
  });
  const migrated = {
    [MODULE_ID]: { auctions: [other] },
    [native]: { auctions: [lot], bids: [bid], buyouts: [buyout] },
  };
  assert.deepEqual(auctionTransition(migrated, houses, false), {});
  const back = auctionTransition(migrated, houses, true);
  assert.deepEqual(back[`flags.${MODULE_ID}.auctions`], [other, lot]);
  assert.deepEqual(back[`flags.${MODULE_ID}.buyouts`], [buyout]);
  flags[native].bids[0].price = "6gp";
  assert.throws(() => auctionTransition(flags, houses, false), /Conflicting bids/);
  assert.equal(flags[MODULE_ID].bids[0].price, "5gp");
});

test("players cannot start a service transition directly", async (t) => {
  const prior = globalThis.game;
  globalThis.game = { user: { isGM: false } };
  t.after(() => {
    globalThis.game = prior;
  });
  assert.equal(await transitionService("banker", true), false);
});
