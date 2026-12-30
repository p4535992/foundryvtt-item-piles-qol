import assert from "node:assert/strict";
import test from "node:test";
import { applyStock, drawStock } from "../src/scripts/features/pile-builder/stock.js";
import { catalog } from "../src/scripts/features/universal-merchant/catalog.js";
import { documentSearch } from "../src/scripts/lib/document-search.js";
import { indexNames } from "../src/scripts/features/common/name-filter.ts";
import { searchableItem } from "../src/scripts/features/common/item-search.js";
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

test("Babele indexes both languages once per UUID, including world imports and visible recipe names", async (t) => {
  const { packs, modules, items } = setup(t);
  const entry = Object.freeze({ _id: "rope", name: "Corda", originalName: "Rope" });
  const pack = {
    collection: "system.gear",
    documentName: "Item",
    visible: true,
    metadata: { label: "Equipment" },
    index: new Map([
      [entry._id, entry],
      ["torch", { _id: "torch", name: "Torch" }],
    ]),
    getIndex() {
      return this.index;
    },
    getUuid: (id) => "Compendium.system.gear.Item." + id,
  };
  packs.push(pack, { ...pack, visible: false, getIndex: () => assert.fail("hidden index") });
  packs.get = (key) => (key === pack.collection ? pack : undefined);
  modules.set("babele", { active: true });
  const { game } = globalThis;
  game.babele = {
    translateField(field, key, data) {
      assert.equal(field, "name");
      assert.equal(key, pack.collection);
      if (data.name === "Torch") return "Torcia";
    },
  };
  const imported = {
    name: "Lanterna",
    uuid: "Item.lantern",
    flags: { babele: { originalPayload: { name: "Lantern" } } },
  };
  const linked = { name: "Travel rope", uuid: "Item.linked", _stats: { compendiumSource: pack.getUuid("rope") } };
  items.push(
    imported,
    linked,
    { name: "Rope", uuid: "Item.world" },
    { name: "Corda", uuid: "Item.hidden", visible: false },
  );
  const search = await documentSearch("Item", "World");
  const expected = [pack.getUuid("rope"), "Item.world", "Item.linked"].sort();
  for (const term of ["Corda", "Rope"])
    assert.deepEqual(
      search
        .exact(term)
        .map((r) => r.uuid)
        .sort(),
      expected,
    );
  assert.equal(search.exact("Torcia")[0].uuid, pack.getUuid("torch"));
  assert.equal(search.exact("Lantern")[0].uuid, imported.uuid);
  assert.equal(search.browse("lantern").filter((r) => r.uuid === imported.uuid).length, 1);
  assert.deepEqual(indexNames(["corda"], (name) => [name])("rope"), ["corda"]);
  assert.deepEqual(searchableItem(imported).aliases, ["Lantern"]);
  assert.equal(
    searchableItem({ ...imported, system: { identified: false, unidentified: { name: "Mystery" } } }).aliases,
    undefined,
  );
  modules.get("babele").active = false;
  const plain = await documentSearch("Item", "World");
  assert.deepEqual(
    plain.exact("Rope").map((r) => r.uuid),
    ["Item.world"],
  );
  assert.equal(plain.exact("Lantern").length, 0);
  assert.deepEqual(indexNames(["corda"], (name) => [name])("rope"), []);
});

test("Universal Merchant refuses players, stale recipients and out-of-catalog items even after a partial load", async (t) => {
  const { actor, docs, packs, items, api } = setup(t);
  const item = { documentName: "Item", id: "t", uuid: "Item.t", name: "Torch", visible: true, system: { quantity: 1 } };
  items.push(item);
  const { game, foundry } = globalThis;
  game.items = new Map([[item.id, item]]);
  docs.set(item.uuid, item);
  const pack = {
    visible: true,
    collection: "test.broken",
    documentName: "Item",
    metadata: { label: "Broken" },
    getIndex: () => {
      throw new Error("offline");
    },
  };
  packs.push(pack);
  game.user.isGM = false;
  await assert.rejects(catalog(actor), /Unavailable/);
  game.user.isGM = true;
  const snapshot = await catalog(actor);
  assert.deepEqual(snapshot.skipped, ["Broken"]);
  await assert.rejects(snapshot.inspect("Actor.unknown.Item.secret"), /Changed/);
  foundry.utils.hasProperty = () => true;
  api.canItemStack = () => true;
  api.isValidItemPile = () => false;
  const offer = await snapshot.inspect(item.uuid);
  await assert.rejects(offer.quote(0).give(), /Changed/);
  const grant = offer.quote(1).give;
  game.user.isGM = false;
  await assert.rejects(grant(), /Unavailable/);
  game.user.isGM = true;
  game.settings = { get: () => false };
  await assert.rejects(grant(), /Unavailable/);
  game.settings = { get: () => true };
  game.actors.delete(actor.id);
  await assert.rejects(grant(), /Unavailable/);
});

test("Universal Merchant quotes are rechecked after stacking, and a cancelled stack never charges the actor", async (t) => {
  const { actor, docs, api, packs } = setup(t);
  const { game, foundry } = globalThis;
  const uuid = "Compendium.system.gear.Item.rope";
  const item = {
    documentName: "Item",
    id: "rope",
    _id: "rope",
    uuid,
    name: "Rope",
    type: "loot",
    system: { quantity: 1 },
  };
  docs.set(uuid, item);
  const pack = {
    collection: "system.gear",
    visible: true,
    documentName: "Item",
    metadata: { label: "Equipment" },
    index: new Map([[item.id, item]]),
    getIndex: () => pack.index,
    getUuid: () => uuid,
  };
  packs.push(pack);
  packs.get = (key) => (key === pack.collection ? pack : undefined);
  foundry.utils.hasProperty = () => true;
  api.canItemStack = () => true;
  api.isValidItemPile = () => false;
  let cost = 3;
  api.getPricesForItem = (_item, { quantity }) => [
    { primary: true, totalCost: cost * quantity, priceString: "gp", prices: [] },
  ];
  api.getPaymentData = (total) => ({ canBuy: true, finalPrices: [{ quantity: total }], buyerChange: [] });
  const changes = [];
  let accept = false,
    changeCost = false;
  game.itempiles.Transaction = class {
    async appendItemChanges([entry]) {
      assert.equal(entry.item._stats.compendiumSource, uuid);
      assert.equal(entry.item._id, undefined);
      assert.equal(entry.quantity, 2);
      if (changeCost) cost++;
    }
    prepare() {
      return { itemsToCreate: accept ? [{}] : [], itemDeltas: [] };
    }
    async appendCurrencyChanges(rows, { remove } = {}) {
      for (const row of rows) changes.push(remove ? -row.quantity : row.quantity);
    }
    async commit() {
      changes.push("delivered");
      return {};
    }
  };
  const snapshot = await catalog(actor);
  const offer = await snapshot.inspect(uuid);
  const { buy } = offer.quote(2);
  await assert.rejects(buy(), /Cancelled/);
  accept = true;
  changeCost = true;
  await assert.rejects(buy(), /Changed/);
  changeCost = false;
  pack.visible = false;
  await assert.rejects(buy(), /Changed/);
  assert.deepEqual(changes, []);
  pack.visible = true;
  globalThis.ui = { notifications: { info() {} } };
  t.after(() => delete globalThis.ui);
  await offer.quote(2).buy();
  assert.deepEqual(changes, [-8, "delivered"]);
  assert.equal(item._stats, undefined);
});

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
