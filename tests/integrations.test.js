import assert from "node:assert/strict";
import test from "node:test";
import { requireItemPiles } from "../src/scripts/integrations/index.ts";

test("Item Piles must be active and provide the inventory API before QoL activates", (t) => {
  const prior = globalThis.game;
  const host = { active: false };
  globalThis.game = { modules: new Map([["item-piles", host]]) };
  t.after(() => {
    if (prior === undefined) delete globalThis.game;
    else globalThis.game = prior;
  });
  assert.throws(requireItemPiles, /must be enabled/);
  host.active = true;
  assert.throws(requireItemPiles, /inventory API/);
  globalThis.game.itempiles = { API: { isValidItemPile() {} } };
  assert.throws(requireItemPiles, /inventory API/);
  globalThis.game.itempiles.API.transferItems = () => {};
  assert.equal(requireItemPiles(), globalThis.game.itempiles);
});
