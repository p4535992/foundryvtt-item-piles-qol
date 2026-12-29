import assert from "node:assert/strict";
import test from "node:test";
import { applyStock, drawStock } from "../src/scripts/features/pile-builder/stock.js";
import reward from "../src/scripts/features/container-qol/integrations/better-rolltables/index.js";

function setup(t) {
  const actor = { id: "customer", uuid: "Actor.customer", documentName: "Actor", isOwner: true };
  const docs = new Map(),
    packs = [],
    modules = new Map(),
    items = [];
  t.after(() => {
    delete globalThis.game;
    delete globalThis.foundry;
  });
  globalThis.game = {
    user: { isGM: true },
    actors: new Map([[actor.id, actor]]),
    packs,
    modules,
    collections: new Map([["Item", items]]),
    itempiles: { API: { ITEM_QUANTITY_ATTRIBUTE: "system.quantity" } },
    i18n: { format: (key) => key },
  };
  globalThis.foundry = {
    utils: {
      fromUuid: (id) => docs.get(id),
      getProperty: (obj, key) => key.split(".").reduce((o, k) => o?.[k], obj),
      deepClone: structuredClone,
    },
  };
  return { actor, docs, packs, modules, items, api: globalThis.game.itempiles.API };
}

test("disabled builder or auctioneer cannot convert a pile, stock it or draw new inventory", async (t) => {
  const { actor, api } = setup(t);
  const switches = { enablePileBuilder: false, enableAuctioneer: true };
  globalThis.game.settings = { get: (_id, key) => switches[key] };
  let writes = 0;
  api.isValidItemPile = () => false;
  api.updateItemPile = () => writes++;
  await assert.rejects(drawStock(actor, []), /ActorUnavailable/);
  await assert.rejects(applyStock(actor, "merchant", []), /ActorUnavailable/);
  switches.enablePileBuilder = true;
  switches.enableAuctioneer = false;
  await assert.rejects(applyStock(actor, "auctioneer-qol", []), /ActorUnavailable/);
  assert.equal(writes, 0);
});

test("native text stock accepts unique normalized names and skips ambiguous or broken references", async (t) => {
  const { actor, docs, packs, items } = setup(t);
  const item = {
    documentName: "Item",
    name: "Câble",
    uuid: "Item.rope",
    toObject: () => ({ _id: "rope", name: "Câble", system: { quantity: 3 } }),
  };
  docs.set(item.uuid, item);
  items.push(item, { name: "Torch", uuid: "Item.torch" });
  packs.push({
    visible: true,
    documentName: "Item",
    metadata: { label: "Equipment" },
    getIndex: async () => [{ _id: "t", name: "TORCH" }],
    getUuid: (id) => "Compendium.t." + id,
  });
  const table = {
    name: "Cargo",
    documentName: "RollTable",
    drawMany: async (n, opts) => {
      assert.equal(n, 3);
      assert.deepEqual(opts, { recursive: true, displayChat: false });
      return { results: [{ name: "cable" }, { name: "torch" }, { name: "Câble", documentUuid: "Item.missing" }] };
    },
  };
  docs.set("RollTable.t", table);
  const result = await drawStock(actor, [{ uuid: "RollTable.t", draws: 3 }]);
  assert.deepEqual(result.entries, [{ item: { name: "Câble", system: { quantity: 3 } }, quantity: 3 }]);
  assert.deepEqual(result.skipped, ["torch", "Câble"]);
});

test("BRT gets the requested draw count without resetting or drawing through Foundry again", async (t) => {
  const { actor, api, docs, modules } = setup(t);
  const table = { documentName: "RollTable", name: "BRT", drawMany: () => assert.fail("double draw") };
  docs.set("RollTable.t", table);
  const data = { _id: "source", name: "Copper Ring", system: { quantity: 6 } };
  modules.set("better-rolltables", {
    active: true,
    api: {
      retrieveItemsDataFromRollTableResult: async (args) => {
        assert.equal(args.table, table);
        assert.equal(args.options.rollsAmount, 2);
        assert.equal(args.options.resetTable, false);
        return [data];
      },
    },
  });
  const preview = await drawStock(actor, [{ uuid: "RollTable.t", draws: 2 }]);
  assert.equal(preview.entries[0].quantity, 6);
  assert.equal(data._id, "source");
  api.addItems = (recipient, entries, opts) => {
    assert.equal(recipient, actor);
    assert.deepEqual(entries, preview.entries);
    assert.equal(opts.removeExistingActorItems, false);
    return entries;
  };
  assert.equal(reward.isActivable(), true);
  const entry = { source: "RollTable.t", target: 2, claims: [], hours: 2 };
  assert.equal(await reward.execute({ actor, entry, id: "claim", valid: () => true }), true);
  assert.equal(data._id, "source");
  globalThis.game.time = { worldTime: 7199 };
  entry.claims.push({ actor: actor.uuid, time: 0 });
  const board = { entries: [entry] };
  assert.equal(reward.describe({ actor, entry, board }).reason, "cooldown");
  globalThis.game.time.worldTime = 7200;
  assert.equal(reward.describe({ actor, entry, board }).options.length, 1);
  entry.hours = 0;
  assert.equal(reward.describe({ actor, entry, board }).reason, "claimed");
  modules.get("better-rolltables").api = {};
  assert.equal(reward.isActivable(), false);
  await assert.rejects(drawStock(actor, [{ uuid: "RollTable.t", draws: 2 }]), /BrtUnavailable/);
});

test("validate all tables before drawing and require a live GM actor before changing any stock", async (t) => {
  const { actor, docs, api } = setup(t);
  docs.set("RollTable.good", {
    documentName: "RollTable",
    drawMany: () => assert.fail("invalid batch consumed a draw"),
  });
  await assert.rejects(
    drawStock(actor, [
      { uuid: "RollTable.good", draws: 1 },
      { uuid: "missing", draws: 1 },
    ]),
    /InvalidTable/,
  );
  globalThis.game.user.isGM = false;
  await assert.rejects(applyStock(actor, "merchant", []), /ActorUnavailable/);
  globalThis.game.user.isGM = true;
  let converted = false;
  api.isValidItemPile = () => converted;
  api.getActorFlagData = () => ({ type: "merchant" });
  api.updateItemPile = async () => {};
  api.addItems = () => assert.fail("stock delivered after a conversion veto");
  await assert.rejects(applyStock(actor, "merchant", [{}]), /ConversionFailed/);
  api.updateItemPile = async (a, data) => {
    assert.equal(a, actor);
    assert.deepEqual(data, { type: "merchant", enabled: true });
    converted = true;
  };
  await applyStock(actor, "merchant", []);
  api.updateItemPile = () => assert.fail("redundant conversion on restock");
  api.addItems = async (a, entries, options) => {
    assert.equal(a, actor);
    assert.equal(entries.length, 1);
    assert.equal(options.removeExistingActorItems, false);
    return false;
  };
  await assert.rejects(applyStock(actor, "merchant", [{}]), /StockFailed/);
});
