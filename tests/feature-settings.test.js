import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import { MODULE_ID } from "../src/scripts/constants.ts";
import { accepts, eventData } from "../src/scripts/features/audit-log/events.js";
import { auditLog } from "../src/scripts/features/audit-log/index.js";
import { append, drain, rows } from "../src/scripts/features/audit-log/journal.js";
import { logStation } from "../src/scripts/features/audit-log/station.js";
import { serialize } from "../src/scripts/features/audit-log/viewer.js";
import { observe } from "../src/scripts/features/audit-log/observe.js";
import { bankers } from "../src/scripts/features/bankers/module.js";
import { auctioneer } from "../src/scripts/features/auctioneer/module.js";
import { pileBuilder } from "../src/scripts/features/pile-builder/index.js";
import { workbench } from "../src/scripts/features/workbench/index.js";
import { ownedOperations } from "../src/scripts/features/transfers/owned-batch.js";
import { appraiser } from "../src/scripts/features/appraiser/index.js";
import { composter } from "../src/scripts/features/composter/index.js";
import { receive as compost } from "../src/scripts/features/composter/service.js";
import { quote, rateFor, unitPrice, inventory as compostable } from "../src/scripts/features/composter/pricing.js";
import { automatic, receive as appraise } from "../src/scripts/features/appraiser/service.js";
import { providerFor, publicItem, unidentified, usableItem } from "../src/scripts/features/identification/index.js";
import { protectRecipes, protectExperiments } from "../src/scripts/features/workbench/identification.js";
import { enchanter } from "../src/scripts/features/enchanter/index.js";
import { quartermaster } from "../src/scripts/features/quartermaster/index.js";
import { providers as stores } from "../src/scripts/features/quartermaster/integrations/registry.js";
import { linked, manage as manageStores } from "../src/scripts/features/quartermaster/catalog.js";
import { discover, execute } from "../src/scripts/features/quartermaster/storage.js";
import { registerReservations } from "../src/scripts/features/enchanter/coordination.js";
import { policyFor, permits } from "../src/scripts/features/enchanter/operations.js";
import {
  catalog as enhancements,
  providers as enchanters,
} from "../src/scripts/features/enchanter/integrations/registry.js";
import { session } from "../src/scripts/features/enchanter/session.js";
import { registerLinks, linksOf } from "../src/scripts/features/workbench/links.js";
import { storedMaterials } from "../src/scripts/features/workbench/storage.js";
import { describeRecipe, materialGroups } from "../src/scripts/features/workbench/catalog.ts";
import { nativeRequirements, withInventory } from "../src/scripts/features/workbench/integrations/inventory.ts";
import { stackedInventory } from "../src/scripts/features/workbench/integrations/mastercrafted/inventory.js";
import { compare, mergeUpdates, needsReview } from "../src/scripts/features/item-stacking/compatibility.js";
import { review, resolveChoice } from "../src/scripts/features/item-stacking/service.js";
import { debitHistory, portion, stackPath } from "../src/scripts/features/common/item-identity.js";
import { moduleSocket } from "../src/scripts/socket/module-socket.ts";
import { providers, catalog } from "../src/scripts/features/workbench/integrations/registry.ts";
import { applyShortcuts } from "../src/scripts/features/workbench/settings.ts";
import { editableActor } from "../src/scripts/features/common/documents.js";
import { directoryEnabled, serviceEnabled } from "../src/scripts/features/common/feature-settings.js";
import { serviceAllowed } from "../src/scripts/features/common/service-access.js";
import { updateTradeButton } from "../src/scripts/features/transfers/trade-button.js";
import { published } from "../src/scripts/features/transfers/directory-availability.js";
import { transitionService } from "../src/scripts/features/pile-windows/transition.js";

function fixture(t) {
  const settings = new Map(),
    values = new Map(),
    hooks = new Map(),
    notices = [];
  const host = {
    hooks: { PRE_RENDER_INTERFACE: "render", PILE: { PRE_RIGHT_CLICK_ITEM: "vault-menu" } },
    API: {
      isValidItemPile: () => true,
      getActorFlagData: (a) => a.getFlag("item-piles", "data"),
      registerItemPileType: () => assert.fail("Disabled types must not be registered"),
    },
  };
  const game = {
    user: { isGM: true },
    actors: new Map(),
    itempiles: host,
    settings: {
      register(scope, key, options) {
        assert.equal(scope, MODULE_ID);
        settings.set(key, options);
      },
      get(scope, key) {
        assert.equal(scope, MODULE_ID);
        return values.get(key) ?? settings.get(key)?.default;
      },
    },
    i18n: { localize: (k) => k, format: (k) => k },
  };
  const install = {
    game,
    CONFIG: { queries: {} },
    Hooks: {
      on: (name, fn) => {
        if (!hooks.has(name)) hooks.set(name, []);
        hooks.get(name).push(fn);
      },
    },
    ui: { notifications: { warn: (message) => notices.push(message) } },
  };
  for (const [k, v] of Object.entries(install)) {
    const old = globalThis[k];
    globalThis[k] = v;
    t.after(() => {
      if (old === undefined) delete globalThis[k];
      else globalThis[k] = old;
    });
  }
  function actor(id) {
    const doc = {
      documentName: "Actor",
      id,
      isOwner: true,
      getFlag: (scope, key) =>
        scope === MODULE_ID && key === "availableOnAllScenes" ? true : { type: id, enabled: true },
    };
    game.actors.set(id, doc);
    return doc;
  }
  return { settings, values, hooks, notices, host, actor };
}

test("Item Valuation exposes GM world preferences and reads the active system's current units", async (t) => {
  const { settings, hooks } = fixture(t);
  const { game, CONFIG } = globalThis;
  const { itemValuation } = await import("../src/scripts/features/item-valuation/settings.js");
  game.system = { id: "pf2e" };
  itemValuation.registerSettings();
  assert.equal(settings.size, 0);
  game.system.id = "dnd5e";
  itemValuation.registerSettings();
  assert.deepEqual(Object.fromEntries([...settings].map(([key, spec]) => [key, spec.default])), {
    enableItemValuation: false,
    itemValuationPrices: true,
    itemValuationWeights: true,
    itemValuationHomebrew: true,
    itemValuationCurrency: "auto",
    itemValuationWeightUnit: "auto",
    itemValuationEstimates: true,
    itemValuationOverwrite: false,
  });
  assert.ok([...settings.values()].every((s) => s.config && s.scope === "world"));
  const unit = { label: "Gold", conversion: 1 };
  CONFIG.DND5E = { currencies: { gp: unit, unusable: { conversion: 0 } }, weightUnits: { kg: unit } };
  const coins = settings.get("itemValuationCurrency");
  assert.deepEqual(Object.keys(coins.choices), ["auto", "gp"]);
  CONFIG.DND5E.currencies.sp = { label: "Silver", conversion: 10 };
  assert.deepEqual(Object.keys(coins.choices), ["auto", "gp", "sp"]);
  assert.deepEqual(Object.keys(settings.get("itemValuationWeightUnit").choices), ["auto", "kg"]);
  const { document } = new JSDOM(
    [...settings].map(([key]) => `<div class="form-group"><input name="${MODULE_ID}.${key}"></div>`).join(""),
  ).window;
  for (let i = 0; i < 2; i++) for (const render of hooks.get("renderSettingsConfig")) render({}, document.body);
  assert.equal(document.querySelectorAll("fieldset legend").length, 1);
  assert.equal(document.querySelectorAll("fieldset input").length, 8);
  game.user.isGM = false;
  assert.ok([...settings.values()].every((s) => !s.config));
});

async function valuationFixture(t, id = "dnd5e") {
  const { values } = fixture(t);
  const { game } = globalThis;
  game.system = { id };
  const get = game.settings.get;
  game.settings.get = (scope, key) => (scope === id ? undefined : get(scope, key));
  const { itemValuation } = await import("../src/scripts/features/item-valuation/settings.js");
  const { estimateItem } = await import("../src/scripts/features/item-valuation/index.js");
  itemValuation.registerSettings();
  // Load the same CSV modules Vite imports in Foundry.
  const loader = registerHooks({
    load(url, context, next) {
      if (!url.endsWith(".csv?raw")) return next(url, context);
      return {
        shortCircuit: true,
        format: "module",
        source: "export default " + JSON.stringify(readFileSync(new URL(url), "utf8")),
      };
    },
  });
  t.after(() => loader.deregister());
  return { game, values, estimateItem };
}

test("Item Valuation applies saved policies to the preview and rechecks them before any update", async (t) => {
  const { game, values, estimateItem } = await valuationFixture(t);
  const item = {
    id: "world",
    name: "Blanket",
    type: "loot",
    system: { source: { rules: "2014" } },
    canUserModify: () => true,
    update: (changes) => changes,
  };
  game.items = new Map([[item.id, item]]);
  await assert.rejects(estimateItem(item), /disabled/i);
  values.set("enableItemValuation", true);
  values.set("itemValuationCurrency", "sp");
  values.set("itemValuationWeightUnit", "kg");
  const review = await estimateItem(item);
  assert.deepEqual(review.price.native, { value: 5, denomination: "sp" });
  assert.deepEqual(review.weight.native, { value: 1.2, unit: "kg" });
  const manual = await estimateItem(item, { denomination: "ep", weightUnit: "lb" });
  assert.deepEqual(manual.price.native, { value: 1, denomination: "ep" });
  assert.deepEqual(manual.weight.native, { value: 3, unit: "lb" });
  values.set("itemValuationPrices", false);
  await assert.rejects(review.apply({ price: true }), /changed/);
  const weightOnly = await estimateItem(item);
  assert.equal(weightOnly.price.proposed, null);
  assert.deepEqual(await weightOnly.apply({ weight: true }), {
    "system.weight.value": 1.2,
    "system.weight.units": "kg",
  });
  values.set("itemValuationWeights", false);
  values.set("itemValuationPrices", true);
  assert.equal((await estimateItem(item)).weight.proposed, null);
  values.set("itemValuationWeights", true);
  item.system.price = { value: 7, denomination: "gp" };
  assert.equal((await estimateItem(item)).price.status, "existing");
  values.set("itemValuationOverwrite", true);
  const overwrite = await estimateItem(item);
  assert.equal((await overwrite.apply({ price: true }))["system.price.value"], 5);
  item.system.price.value = 8;
  await assert.rejects(overwrite.apply({ price: true }), /changed/);
  item.flags = { "item-piles": { item: { free: true } } };
  assert.equal((await estimateItem(item)).price.status, "protected");
  delete item.flags;
  item.system.price.value = "1d20";
  assert.equal((await estimateItem(item)).price.status, "existing");
  delete item.system.price;
  Object.assign(item, {
    name: "Test longsword",
    type: "weapon",
    system: { type: { baseItem: "longsword" }, source: { rules: "2024" } },
  });
  assert.equal((await estimateItem(item)).price.proposed, 1500);
  values.set("itemValuationHomebrew", false);
  assert.equal((await estimateItem(item)).price.proposed, null);
  Object.assign(item, { name: "Sentinel Shield", type: "equipment" });
  assert.equal((await estimateItem(item)).price.proposed, 41000);
  values.set("itemValuationEstimates", false);
  const exact = await estimateItem(item);
  assert.equal(exact.price.proposed, null);
  assert.equal(exact.weight.proposed, 6);
  values.set("enableItemValuation", false);
  await assert.rejects(exact.apply({ weight: true }), /disabled/i);
});

test("Item Valuation matches both bonus positions without mixing grades, sources or D&D editions", async (t) => {
  const { game, values, estimateItem } = await valuationFixture(t);
  values.set("enableItemValuation", true);
  const weapon = (name, rules, source) => ({
    name,
    type: "weapon",
    system: { source: { rules }, type: { baseItem: "longsword" } },
    _stats: { compendiumSource: source },
  });
  for (const [year, prices] of [
    ["2014", [40000, 400000, 4000000, null]],
    ["2024", [41500, 401500, 4001500, null]],
  ]) {
    for (const [index, price] of prices.entries()) {
      const bonus = "+" + (index + 1);
      for (const name of [bonus + " Longsword", "Longsword " + bonus, "LONGSWORD,  " + bonus]) {
        const result = await estimateItem(weapon(name, year));
        assert.equal(result.match, "name");
        assert.equal(result.price.proposed, price);
        assert.equal(result.weight.proposed, 3);
      }
    }
  }
  const plain = "Compendium.dnd5e.items.Item.10ZP2Bu3vnCuYMIB";
  assert.equal((await estimateItem(weapon("Longsword", "2014"))).price.proposed, 1500);
  assert.equal((await estimateItem(weapon("+4 Longsword", "2014", plain))).price.proposed, null);
  assert.equal(
    (await estimateItem(weapon("+1 Longsword", "2024", "Compendium.dnd5e.equipment24.Item.dmgWeapon12or300"))).price
      .proposed,
    41500,
  );
  assert.equal(
    (await estimateItem(weapon("+2 Longsword", "2014", "Compendium.dnd5e.items.Item.IPkf0XNowClwXnjQ"))).match,
    "conflict",
  );
  assert.equal((await estimateItem(weapon("+1 Longsword +2", "2024"))).price.proposed, null);
  assert.equal((await estimateItem(weapon("Longsword +10", "2024"))).price.proposed, null);
  assert.equal((await estimateItem(weapon("+1 Longsword", undefined))).match, "ambiguous");
  const armor = { name: "Plate Armor +1", type: "equipment", system: { source: { rules: "2024" } } };
  assert.equal((await estimateItem(armor)).price.proposed, 550000);
  assert.equal((await estimateItem({ ...armor, name: "+1 Shield" })).price.proposed, 41000);
  game.modules = new Map([["babele", { active: true }]]);
  assert.equal(
    (await estimateItem({ ...weapon("Spada lunga +1", "2014"), originalName: "+1 Longsword" })).price.proposed,
    40000,
  );
  assert.equal(
    (await estimateItem({ ...weapon("Longsword +2", "2014"), originalName: "+1 Longsword" })).match,
    "ambiguous",
  );
  values.set("itemValuationEstimates", false);
  assert.equal((await estimateItem(weapon("+1 Longsword", "2024"))).price.proposed, null);
  assert.equal((await estimateItem(weapon("+1 Longsword", "2014"))).price.proposed, 40000);
});

function valuationPack(collection, documents) {
  const index = new Map(documents.map((doc) => [doc._id, doc]));
  return [
    collection,
    { collection, documentName: "Item", visible: true, index, getDocument: async (id) => index.get(id) },
  ];
}

test("Item Valuation prefers official values per field and checks the source again before saving", async (t) => {
  const { game, values, estimateItem } = await valuationFixture(t);
  values.set("enableItemValuation", true);
  values.set("itemValuationEstimates", false);
  const sword = {
    _id: "IPkf0XNowClwXnjQ",
    name: "Longsword +1",
    type: "weapon",
    system: { source: { rules: "2014" }, price: { value: 45, denomination: "pp" }, weight: { value: 0, units: "lb" } },
  };
  game.packs = new Map([valuationPack("dnd5e.items", [sword])]);
  const item = {
    id: "sword",
    name: "+1 Longsword",
    type: "weapon",
    system: { source: { rules: "2014" } },
    canUserModify: () => true,
    update: (changes) => changes,
  };
  game.items = new Map([[item.id, item]]);
  const review = await estimateItem(item);
  assert.equal(review.price.proposed, 45000);
  assert.match(review.price.evidence, /Compendium\.dnd5e\.items\.Item\.IPkf0XNowClwXnjQ/);
  assert.equal(review.weight.proposed, 3);
  sword.system.price.value = 0;
  sword.system.weight = { value: 2, units: "kg" };
  await assert.rejects(review.apply({ price: true }), /valuation changed/i);
  const changed = await estimateItem(item);
  assert.equal(changed.price.proposed, 40000);
  assert.equal(changed.weight.proposed, 5);
  item.system.weight = { value: 4, units: "lb" };
  assert.equal((await estimateItem(item)).weight.status, "existing");
  game.packs.get("dnd5e.items").getDocument = async () => {
    throw new Error("Offline");
  };
  assert.equal((await estimateItem(item)).price.proposed, 40000);
});

test("Item Valuation uses only the official pack, edition, type and grade for bonus quotes", async (t) => {
  const { game, values, estimateItem } = await valuationFixture(t);
  values.set("enableItemValuation", true);
  const item = { name: "Longsword +1", type: "weapon", system: { source: { rules: "2024" } } };
  const quoted = (id, name, gp, rules = "2024") => ({
    _id: id,
    name,
    type: "weapon",
    system: { source: { rules }, price: { value: gp, denomination: "gp" } },
  });
  const premium = "dnd-dungeon-masters-guide.equipment";
  game.packs = new Map([
    valuationPack("world.items", [quoted("custom", "+1 Longsword", 1)]),
    valuationPack("dnd5e.equipment24", [
      quoted("old", "+1 Longsword", 400, "2014"),
      quoted("higher", "Longsword +2", 4000),
      { ...quoted("other", "Longsword +1", 1), type: "equipment" },
      quoted("phbwepLongsword0", "Longsword", 15),
      quoted("dmgWeapon12or300", "Weapon, +1, +2, or +3", 60),
    ]),
  ]);
  assert.equal((await estimateItem(item)).price.proposed, 41500);
  const core = game.packs.get("dnd5e.equipment24");
  core.index.get("phbwepLongsword0").system.price.value = 20;
  assert.equal((await estimateItem(item)).price.proposed, 42000);
  const custom = {
    ...item,
    name: "Scouting Sword",
    system: { ...item.system, type: { baseItem: "longsword" }, rarity: "uncommon" },
  };
  assert.equal((await estimateItem(custom)).price.proposed, 42000);
  game.packs.set(...valuationPack(premium, [quoted("sword", "+1 Longsword", 430)]));
  const live = await estimateItem(item);
  assert.equal(live.price.proposed, 43000);
  assert.equal(live.weight.proposed, 3);
  values.set("itemValuationEstimates", false);
  values.set("itemValuationHomebrew", false);
  assert.equal((await estimateItem(item)).price.proposed, 43000);
  core.index.set("another", quoted("another", "Longsword +1", 470));
  const linked = { ...item, _stats: { compendiumSource: "Compendium." + premium + ".Item.sword" } };
  assert.equal((await estimateItem(linked)).price.proposed, 43000);
  assert.equal((await estimateItem({ ...linked, name: "Longsword +2" })).match, "conflict");
  core.index.delete("another");
  game.packs.get(premium).visible = false;
  assert.equal((await estimateItem(item)).price.proposed, null);
});

test("Item Valuation honors sale quantities and rejects edits if the item changes during a pack read", async (t) => {
  const { game, values, estimateItem } = await valuationFixture(t);
  values.set("enableItemValuation", true);
  const arrows = {
    _id: "phbamoArrows0000",
    name: "Arrows",
    type: "consumable",
    system: { source: { rules: "2024" }, price: { value: 2, denomination: "gp" } },
  };
  const bead = { ...arrows, _id: "dmgBeadOfForce00", name: "Bead of Force" };
  game.packs = new Map([valuationPack("dnd5e.equipment24", [arrows, bead])]);
  const item = {
    id: "lot",
    name: "Arrows",
    type: "consumable",
    system: { source: { rules: "2024" } },
    _stats: { modifiedTime: 1 },
    canUserModify: () => true,
    update: (changes) => changes,
  };
  game.items = new Map([[item.id, item]]);
  assert.equal((await estimateItem({ ...item, name: bead.name })).price.proposed, null);
  const review = await estimateItem(item);
  assert.equal(review.price.quantity, 20);
  assert.equal(review.price.proposed, 200);
  await assert.rejects(review.apply({ price: true }), /sale quantity/i);
  item.flags = { "item-piles": { system: { quantityForPrice: 20 } } };
  const checked = await estimateItem(item);
  assert.equal((await checked.apply({ price: true }))["system.price.value"], 2);
  game.packs.get("dnd5e.equipment24").getDocument = async () => {
    item._stats.modifiedTime++;
    return arrows;
  };
  await assert.rejects(checked.apply({ price: true }), /unavailable or changed/i);
});

test("Item Valuation uses Black Flag units for a live quote ahead of BFRD estimates", async (t) => {
  const { game, values, estimateItem } = await valuationFixture(t, "black-flag");
  values.set("enableItemValuation", true);
  const item = { name: "Fishing Tackle", type: "gear", system: {} };
  const source = {
    ...item,
    _id: "JzAY67DXkzOP4fF4",
    system: {
      price: { value: 25, denomination: "sp" },
      weight: { value: 8, unit: "ounce" },
    },
  };
  game.packs = new Map([valuationPack("black-flag.items", [source])]);
  const review = await estimateItem(item);
  assert.equal(review.price.proposed, 250);
  assert.equal(review.weight.proposed, 0.5);
});

test("Item Valuation preserves Black Flag wand prices and never prices a +4 as mundane gear", async (t) => {
  const { values, estimateItem } = await valuationFixture(t, "black-flag");
  values.set("enableItemValuation", true);
  for (const [grade, price] of [
    [1, 100000],
    [2, 500000],
    [3, 1500000],
    [4, null],
  ]) {
    for (const name of [
      "+" + grade + " Wand of the War Mage",
      "Wand of the War Mage +" + grade,
      "Wand of the War Mage, +" + grade,
    ]) {
      const review = await estimateItem({ name, type: "gear", system: {} });
      assert.equal(review.match, "name");
      assert.equal(review.price.proposed, price);
    }
  }
  const sword = await estimateItem({ name: "+4 Longsword", type: "weapon", system: { type: { base: "longsword" } } });
  assert.equal(sword.price.proposed, null);
  assert.equal(sword.weight.proposed, 3);
});

test("disabled financial services skip type, vault and archive setup, keep official types independent and refuse conversion", async (t) => {
  const { settings, values, hooks, notices, host, actor } = fixture(t);
  for (const [feature, key] of [
    [bankers, "enableBankers"],
    [auctioneer, "enableAuctioneer"],
  ]) {
    feature.registerSettings();
    const spec = settings.get(key);
    assert.deepEqual([spec.scope, spec.type, spec.default, spec.requiresReload], ["world", Boolean, true, true]);
    values.set(key, false);
    await feature.activate(host);
  }
  assert.deepEqual(globalThis.CONFIG.queries, {});
  assert.equal(hooks.has("vault-menu"), false);
  for (const kind of ["banker", "auctioneer"]) {
    const type = kind + "-qol",
      doc = actor(type);
    assert.equal(
      hooks.get("render").some((fn) => fn(doc) === false),
      true,
    );
    assert.equal(serviceAllowed(doc, type), false);
    assert.equal(published(doc), false);
    assert.equal(published(actor(kind)), true);
    assert.equal(await transitionService(kind, true), false);
    assert.equal(
      hooks.get("render").every((fn) => fn(actor(kind)) === undefined),
      true,
    );
  }
  assert.equal(notices.length, 4);
  values.set("enableBankers", true);
  assert.equal(serviceEnabled("banker-qol"), true);
  assert.equal(serviceEnabled("auctioneer-qol"), false);
  assert.equal(serviceEnabled("vault"), true);
});

test("owned moves account for each row once when two sources share a destination", async (t) => {
  const { host, values } = fixture(t);
  const old = globalThis.foundry;
  globalThis.foundry = {
    utils: {
      hasProperty: (item, path) => path === "system.quantity" && !!item.system?.quantity,
      setProperty: (doc, path, value) => {
        const keys = path.split(".");
        const last = keys.pop();
        const parent = keys.reduce((obj, k) => (obj[k] ??= {}), doc);
        parent[last] = value;
      },
    },
  };
  t.after(() => {
    if (old === undefined) delete globalThis.foundry;
    else globalThis.foundry = old;
  });
  host.API.ITEM_QUANTITY_ATTRIBUTE = "system.quantity";
  host.API.getItemQuantity = (i) => i.system.quantity;
  host.API.canItemStack = () => true;
  host.API.findSimilarItem = (items) => items[0];
  values.set("confirmItemStacking", false);
  function stack(id, n) {
    const raw = { name: "Ingot", type: "loot", system: { quantity: n }, flags: {} };
    return { ...raw, id, uuid: "Item." + id, toObject: () => structuredClone(raw), getFlag: () => false };
  }
  const lines = [
    { item: stack("first", 4), amount: 3 },
    { item: stack("second", 2), amount: 2 },
  ];
  const target = { items: [] };
  target.items.get = (id) => target.items.find((i) => i.id === id);
  const plan = async () => ownedOperations(target, lines, true, await review(target, lines));
  const created = await plan();
  assert.deepEqual(
    created.map((o) => o.action),
    ["create", "update", "delete"],
  );
  const data = created[0].data[0];
  assert.equal(data.system.quantity, 5);
  assert.deepEqual(
    data.flags[MODULE_ID].stack.origins.map((r) => r.quantity),
    [2, 3],
  );
  target.items.push(stack("existing", 1));
  const updated = await plan();
  assert.deepEqual(
    updated.map((o) => o.action),
    ["update", "update", "delete"],
  );
  assert.equal(updated[0].updates[0]["system.quantity"], 6);
  assert.deepEqual(
    updated[0].updates[0][stackPath].origins.map((r) => r.quantity),
    [2, 3, 1],
  );
  assert.equal(target.items[0].system.quantity, 1);
});

test("Composter uses the station rate and rounds down once on the selected quantity", (t) => {
  const { host, actor, settings, values } = fixture(t);
  composter.registerSettings();
  assert.equal(settings.get("enableComposter").default, true);
  assert.equal(rateFor(actor("composter-qol")), 100);
  values.set("enableComposter", false);
  assert.equal(serviceEnabled("composter-qol"), false);
  const coin = { exchangeRate: 0.01 };
  Object.assign(host.API, {
    CURRENCIES: [coin, { exchangeRate: 1 }],
    getPaymentData: (value) => ({ finalPrices: [{ ...coin, cost: Math.round(value * 100) }] }),
    getStringFromCurrencies: (prices) => prices[0].cost + "cp",
  });
  assert.equal(quote(0.01, 1, 50).value, 0);
  assert.equal(quote(0.01, 3, 50).value, 0.01);
  assert.equal(quote(0.29, 1, 100).value, 0.29);
  assert.equal(quote(4, 3, 50).value, 6);
  assert.deepEqual(quote(10, 1, 0).entries, []);
  for (const rate of [-1, 101, 50.5, NaN]) assert.equal(quote(1, 1, rate), undefined);
  for (const n of [0, -1, 0.1, Number.MAX_SAFE_INTEGER + 1]) assert.equal(quote(1, n, 50), undefined);
  const gold = { type: "item", primary: true, abbreviation: "{#}GP", exchangeRate: 1, data: { uuid: "gold" } };
  Object.assign(host.API, {
    CURRENCIES: [gold, coin],
    getPaymentData: () => ({ finalPrices: [] }),
    calculateCurrencies: (base, factor) => (base === "1GP" ? factor + "GP" : ""),
    getCurrenciesFromString: (str) => [{ ...gold, quantity: parseFloat(str) }],
    getStringFromCurrencies: (entries) => entries[0].cost + "GP",
  });
  const payout = quote(3, 2, 50);
  assert.equal(payout.net, "3GP");
  assert.equal(payout.entries[0].data.uuid, "gold");
  assert.equal(payout.entries[0].quantity, 3);
});

test("Composter discards unpriced items without converting special prices into zero", (t) => {
  const { host } = fixture(t);
  const item = { flags: {} };
  host.API.CURRENCIES = [];
  for (const offers of [[], undefined, [{ free: true }], [{ primary: true, totalCost: 0, prices: [] }]]) {
    host.API.getPricesForItem = () => offers;
    const unit = unitPrice({}, item);
    assert.equal(unit, 0);
    assert.deepEqual(quote(unit, 2, 100), { gross: "0", net: "0", value: 0, entries: [] });
    assert.equal(quote(unit, 0, 100), undefined);
  }
  host.API.getPricesForItem = () => [{ primary: true, totalCost: 0, prices: [{ secondary: true }] }];
  assert.equal(unitPrice({}, item), undefined);
  host.API.getPricesForItem = () => [];
  item.flags["item-piles"] = { item: { sellPrices: [[{ quantity: 1 }]] } };
  assert.equal(unitPrice({}, item), undefined);
});

test("Composter rechecks the owner, publication, price, hidden gear and exact stack before issuing currency", async (t) => {
  const { actor, host, values } = fixture(t);
  const { game } = globalThis;
  const station = actor("composter-qol"),
    hero = actor("hero");
  station.uuid = "Actor.station";
  hero.uuid = "Actor.hero";
  const player = { id: "player", active: true };
  game.users = new Map([[player.id, player]]);
  game.users.activeGM = game.user;
  hero.testUserPermission = (user) => user === player;
  const old = globalThis.foundry;
  t.after(() => {
    if (old === undefined) delete globalThis.foundry;
    else globalThis.foundry = old;
  });
  globalThis.foundry = {
    utils: { fromUuidSync: (id) => [station, hero].find((doc) => doc.uuid === id), hasProperty: () => true },
  };
  const data = { enabled: true, type: "composter-qol", composterRate: 50 };
  let published = true,
    balance = 0,
    refuse = false,
    veto = false;
  station.getFlag = (module, key) => (module === "item-piles" ? data : key === "availableOnAllScenes" && published);
  const item = {
    id: "a",
    name: "Rope",
    type: "loot",
    parent: hero,
    system: { quantity: 4 },
    flags: {},
    _stats: { modifiedTime: 1 },
    toObject: () => ({ _id: item.id, system: { quantity: item.system.quantity }, flags: structuredClone(item.flags) }),
    update: async (changes) => {
      if (veto) return;
      item.system.quantity = changes["system.quantity"];
      if (changes[stackPath]) item.flags[MODULE_ID].stack = changes[stackPath];
    },
    delete: async () => {
      if (!veto) hero.items.delete(item.id);
    },
  };
  hero.items = new Map([[item.id, item]]);
  hero.createEmbeddedDocuments = async (type, [snapshot], options) => {
    assert.equal(type, "Item");
    assert.equal(options.keepId, true);
    hero.items.set(snapshot._id, item);
  };
  const coin = { exchangeRate: 1 };
  Object.assign(host.API, {
    isValidItemPile: (doc) => doc === station,
    getActorItems: (a) => Array.from(a.items.values()),
    getActorCurrencies: () => [{ ...coin, quantity: balance }],
    ITEM_QUANTITY_ATTRIBUTE: "system.quantity",
    getItemQuantity: (i) => i.system.quantity,
    CURRENCIES: [coin],
    getPaymentData: (value) => ({ finalPrices: [{ ...coin, cost: value }] }),
    getStringFromCurrencies: (prices) => prices[0].cost + "gp",
    getPricesForItem: () => [{ primary: true, totalCost: 4, prices: [] }],
  });
  host.Transaction = class {
    async appendCurrencyChanges([entry]) {
      this.amount = entry.quantity;
    }
    prepare() {
      return { itemsToCreate: [], itemsToUpdate: [], documentChanges: { gp: this.amount } };
    }
    async commit() {
      if (refuse) return false;
      if (vetoPayment) return true;
      balance += this.amount;
      return true;
    }
  };
  const request = {
    station: station.uuid,
    actor: hero.uuid,
    item: item.id,
    rate: 50,
    stock: 4,
    amount: 2,
    value: 4,
    unit: 4,
    revision: 1,
  };
  let vetoPayment = false;
  const run = (changes = {}) => compost({ ...request, ...changes }, { user: player });
  assert.equal(await run({ value: 400 }), "changed");
  assert.equal(await run({ revision: 2 }), "changed");
  assert.equal(await run({ amount: 5, value: 10 }), "changed");
  assert.equal(await run({ actor: station.uuid }), "changed");
  hero.testUserPermission = () => false;
  assert.equal(await run(), "changed");
  hero.testUserPermission = (user) => user === player;
  assert.equal(await run({ token: "Scene.unknown.Token.a" }), "changed");
  published = false;
  assert.equal(await run(), "changed");
  published = true;
  values.set("enableComposter", false);
  assert.equal(await run(), "changed");
  values.set("enableComposter", true);
  for (const patch of [{ identified: false }, { equipped: true }, { container: "bag" }]) {
    Object.assign(item.system, patch);
    assert.deepEqual(compostable(hero), []);
    item.system = { quantity: 4 };
  }
  item.flags[MODULE_ID] = { pending: true };
  assert.equal(await run(), "changed");
  item.flags = { "sc-simple-sockets": { sockets: [{ gem: { name: "Ruby" } }] } };
  assert.equal(await run(), "changed");
  item.flags = { "sc-simple-sockets": { gemSubtype: null } };
  assert.deepEqual(compostable(hero), [item]);
  const origins = [
    { uuid: "A", quantity: 2 },
    { uuid: "B", quantity: 2 },
  ];
  item.flags = { [MODULE_ID]: { stack: { origins } } };
  veto = true;
  assert.equal(await run(), "changed");
  veto = false;
  refuse = true;
  assert.equal(await run(), "refused");
  assert.deepEqual(item.flags[MODULE_ID].stack.origins, origins);
  assert.equal(await run({ amount: 4, value: 8 }), "refused");
  assert.equal(hero.items.get(item.id), item);
  assert.equal(item.system.quantity, 4);
  assert.equal(balance, 0);
  refuse = false;
  vetoPayment = true;
  assert.equal(await run(), "refused");
  assert.equal(item.system.quantity, 4);
  assert.equal(balance, 0);
  vetoPayment = false;
  const pending = run();
  assert.equal(await run(), "busy");
  assert.equal(await pending, "done");
  assert.equal(await run(), "changed");
  assert.equal(item.system.quantity, 2);
  assert.deepEqual(item.flags[MODULE_ID].stack.origins, [origins[1]]);
  assert.equal(balance, 4);
  data.composterRate = 0;
  const discard = { stock: 2, value: 0, rate: 0 };
  assert.equal(await run(discard), "changed");
  assert.equal(await run({ ...discard, discard: "false" }), "changed");
  assert.equal(await run({ ...discard, discard: true }), "done");
  assert.equal(hero.items.size, 0);
  assert.equal(balance, 4);

  // With an empty PF2e wallet the first gold stack can exist before Item Piles refreshes its currency cache.
  data.composterRate = 50;
  hero.items.set(item.id, item);
  const gold = { name: "Gold Pieces", type: "treasure", isCoinage: true, system: { quantity: 0 } };
  host.API.getActorCurrencies = () => [{ type: "item", data: { item: gold }, quantity: 0, exchangeRate: 1 }];
  host.API.findSimilarItem = (items, template) => items.filter((i) => i.name === template.name);
  hero.items.contents = [item];
  host.Transaction.prototype.prepare = () => ({ itemsToCreate: [gold], itemsToUpdate: [], documentChanges: {} });
  host.Transaction.prototype.commit = async function () {
    gold.system.quantity = this.amount;
    hero.items.contents = [gold];
    return { itemDeltas: [{ item: gold, quantity: this.amount }] };
  };
  assert.equal(await run({ stock: 2 }), "done");
  assert.equal(hero.items.has(item.id), false);
  assert.equal(gold.system.quantity, 4);

  data.composterRate = 100;
  hero.items.set(item.id, item);
  const unpriced = { stock: 2, rate: 100, unit: 0, value: 0 };
  assert.equal(await run({ ...unpriced, discard: true }), "changed");
  host.API.getPricesForItem = () => [];
  assert.equal(await run(unpriced), "changed");
  assert.equal(hero.items.has(item.id), true);
  assert.equal(await run({ ...unpriced, discard: true }), "done");
  assert.equal(hero.items.has(item.id), false);
  assert.equal(gold.system.quantity, 4);
});

test("appraisal follows the current active GM and rejects requests made under stale approval rules", async (t) => {
  const { actor, host, values } = fixture(t);
  const { game } = globalThis;
  const station = actor("appraiser-qol");
  station.uuid = "Actor.station";
  const hero = actor("hero");
  hero.uuid = "Actor.hero";
  const player = { id: "player", active: true };
  hero.testUserPermission = (user) => user === player;
  const item = {
    id: "unknown",
    uuid: "Actor.hero.Item.unknown",
    parent: hero,
    system: { identified: false },
    _stats: { modifiedTime: 1 },
    getFlag: () => undefined,
    update: async () => {
      item.system.identified = true;
    },
  };
  hero.items = new Map([[item.id, item]]);
  host.API.isValidItemPile = (doc) => doc === station;
  const before = globalThis.foundry;
  t.after(() => {
    if (before === undefined) delete globalThis.foundry;
    else globalThis.foundry = before;
  });
  globalThis.foundry = { utils: { fromUuidSync: (id) => [station, hero].find((d) => d.uuid === id) } };
  game.system = { id: "dnd5e" };
  game.users = new Map([[player.id, player]]);
  game.users.activeGM = game.user = { id: "helper", role: 3, isGM: true };
  appraiser.registerSettings();
  const request = { station: station.uuid, actor: hero.uuid, item: item.id, revision: 1, automatic: false };
  const direct = { ...request, automatic: true };
  assert.equal(await appraise(direct, { user: player }), "changed");
  values.set("appraiserRequireGMApproval", false);
  assert.equal(await appraise(request, { user: player }), "changed");
  const assistant = game.user;
  game.users.activeGM = { id: "gm", role: 4, isGM: true };
  assert.equal(await appraise(direct, { user: player }), "changed");
  assert.equal(item.system.identified, false);
  game.users.activeGM = assistant;
  assert.equal(await appraise(direct, { user: player }), "done");
  assert.equal(item.system.identified, true);
});

test("appraisal requires GM approval by default and only direct providers can skip it", (t) => {
  const { settings, values } = fixture(t);
  appraiser.registerSettings();
  const key = "appraiserRequireGMApproval";
  const spec = settings.get(key);
  assert.deepEqual(
    [spec.scope, spec.config, spec.type, spec.default, spec.requiresReload],
    ["world", true, Boolean, true, false],
  );
  const { game } = globalThis;
  game.system = { id: "dnd5e" };
  const direct = providerFor({ system: { identified: false }, update: assert.fail });
  assert.equal(automatic(direct), false);
  values.set(key, false);
  assert.equal(automatic(direct), true);
  assert.equal(automatic(undefined), false);
  game.system.id = "pf2e";
  assert.equal(
    automatic(providerFor({ identificationStatus: "unidentified", setIdentificationStatus: assert.fail })),
    true,
  );
  game.system.id = "daggerheart";
  const id = "dh-unidentified";
  game.modules = new Map([[id, { active: true, api: { Identify: { Open: assert.fail } } }]]);
  const native = providerFor({ flags: { [id]: { identified: false } } });
  assert.equal(native.id, id);
  assert.equal(automatic(native), false);
  values.set(key, true);
  assert.equal(automatic(direct), false);
});

test("quartermaster only offers linked stores to eligible visitors and isolates provider settings", async (t) => {
  const { settings, values, host, actor, hooks } = fixture(t);
  const { game } = globalThis;
  const mod = "beavers-party-stash";
  const station = actor("quartermaster-qol"),
    hero = actor("hero"),
    other = actor("other"),
    stash = actor("stash"),
    vault = actor("vault");
  const create = (a, data = {}) => {
    a.uuid = "Actor." + a.id;
    a.flags = { "item-piles": { data }, [MODULE_ID]: {} };
    a.getFlag = (scope, k) => a.flags[scope]?.[k];
    a.setFlag = (scope, k, v) => {
      a.flags[scope][k] = v;
    };
    a.items = [];
  };
  create(station, { type: station.id, enabled: true });
  create(hero);
  create(other);
  create(stash);
  create(vault, {
    type: "vault",
    restrictVaultAccess: true,
    vaultAccess: [
      { uuid: hero.uuid, view: true, items: { deposit: true, withdraw: false }, currencies: { withdraw: true } },
    ],
  });
  stash.flags[mod] = { stash: true };
  const original = globalThis.foundry,
    bsi = globalThis.beaversSystemInterface;
  globalThis.foundry = { utils: { fromUuidSync: (id) => game.actors.get(id.slice(6)), randomID: () => "ticket" } };
  t.after(() => {
    globalThis.foundry = original;
    globalThis.beaversSystemInterface = bsi;
  });
  const unused = () => assert.fail("no native writes expected");
  const data = { members: [{ uuid: hero.uuid }], coins: {}, log: [] };
  const api = {
    stash: () => stash,
    data: () => data,
    putIn: unused,
    takeOut: unused,
    coinsIn: unused,
    coinsOut: unused,
  };
  game.modules = new Map([
    [mod, { active: true, api }],
    ["beavers-system-interface", { active: true, version: "2.8.2" }],
    ["item-piles", { active: true }],
  ]);
  globalThis.beaversSystemInterface = {
    actorCurrenciesGet: () => ({}),
    currencyToCurrencies: unused,
    objectAttributeGet: unused,
  };
  Object.assign(host.API, {
    isValidItemPile: (a) => a === station || a === vault,
    isItemPileVault: (a) => a === vault,
    getActorItems: () => [],
    getActorCurrencies: () => [],
    transferItems: unused,
    transferAttributes: unused,
    renderItemPileInterface: unused,
  });
  quartermaster.registerSettings();
  assert.equal(settings.get("enableQuartermaster").requiresReload, true);
  assert.equal(settings.get("quartermaster-" + mod).config, true);
  assert.deepEqual(linked(station, hero), []);
  const editor = manageStores(station);
  const selected = editor.providers.flatMap((p) => p.sources.map((s) => s.uuid));
  const defaults = editor.options.filter((o) => o.checked).map((o) => o.key);
  assert.ok(defaults.includes("materials"));
  assert.ok(!defaults.includes("collect"));
  assert.deepEqual(discover("materials", hero), []);
  await editor.save(selected, defaults);
  assert.equal(discover("collect").length, 0);
  assert.deepEqual(
    discover("materials", hero).map((s) => s.vault),
    [stash],
  );
  await editor.save(
    selected,
    defaults.filter((key) => key !== "materials"),
  );
  assert.equal(manageStores(station).options.find((o) => o.key === "materials").checked, false);
  assert.deepEqual(discover("materials", hero), []);
  assert.equal(linked(station, hero).length, 2);
  const flags = station.flags[MODULE_ID].quartermaster;
  delete flags.materials;
  flags.collect = true;
  assert.equal(discover("collect").length, 2);
  game.user.isGM = false;
  vault.isOwner = false;
  assert.equal(discover("collect").length, 0);
  assert.deepEqual(linked(station, other), []);
  assert.equal(linked(station, hero).length, 2);
  assert.deepEqual(linked(station, hero)[0].access, {
    view: true,
    deposit: true,
    withdraw: false,
    coinsIn: false,
    coinsOut: true,
  });
  assert.deepEqual(
    discover("materials", hero).map((s) => s.vault),
    [stash],
  );
  flags.withdraw = false;
  assert.deepEqual(discover("materials", hero), []);
  assert.equal(linked(station, hero)[0].access.coinsOut, false);
  flags.withdraw = true;
  vault.flags[MODULE_ID].bankVault = { vaultUserId: "owner" };
  assert.deepEqual(
    linked(station, hero).map((s) => s.vault),
    [stash],
  );
  data.members = [];
  assert.deepEqual(linked(station, hero), []);
  data.members.push({ uuid: hero.uuid });
  values.set("quartermaster-" + mod, false);
  assert.deepEqual(linked(station, hero), []);
  values.set("quartermaster-" + mod, true);
  game.modules.get("beavers-system-interface").version = "2.8.1";
  assert.equal(stores[1].diagnose().reason, "incompatible");
  game.modules.get("beavers-system-interface").version = "2.8.2";
  game.modules.get(mod).relationships = { systems: [{ id: "another-system" }] };
  assert.equal(stores[1].diagnose().reason, "unsupported-system");
  game.modules.get(mod).relationships = {};
  game.user.isGM = true;
  Object.assign(game.user, { id: "gm", active: true });
  game.users = { activeGM: game.user };
  const request = {
    actor: hero,
    direction: "withdraw",
    amount: 1,
    reviewed: { id: "coin:gp", name: "Gold", coin: true, quantity: 1 },
    resolve: () => linked(station, hero)[0],
  };
  assert.equal(await execute(stash, [request]), "storageChanged");
  globalThis.beaversSystemInterface.configCurrencies = [{ id: "gp", label: "Gold" }];
  data.coins.gp = 1;
  let withdrawals = 0;
  api.coinsOut = async (target, coins) => {
    assert.equal(target, hero);
    withdrawals++;
    data.coins.gp -= coins.gp;
    data.log.push({ actor: target.uuid, op: "out", amounts: coins });
  };
  assert.equal(await execute(stash, [request]), "completed");
  assert.equal(await execute(stash, [request]), "storageChanged");
  assert.equal(withdrawals, 1);
  data.coins.gp = 1;
  api.coinsOut = async () => {
    withdrawals++;
  };
  assert.equal(await execute(stash, [request, request]), "partial");
  assert.equal(withdrawals, 2);
  assert.equal(await execute(stash, [{ ...request, amount: 0.5 }]), "storageChanged");
  flags.withdraw = false;
  assert.equal(await execute(stash, [request]), "storageChanged");
  assert.equal(withdrawals, 2);
  values.set("enableQuartermaster", false);
  await quartermaster.activate(host);
  assert.equal(hooks.get("render")[0](station), false);
  assert.equal(serviceEnabled("workbench-qol"), true);
  assert.equal(serviceEnabled("enchanter-qol"), true);
});

test("enchanters check nested installed requirements, systems and independent station choices", (t) => {
  const { settings, values, host, hooks, actor } = fixture(t);
  const { game } = globalThis;
  enchanter.registerSettings();
  const gear = "beavers-imbued-gear",
    looting = "beavers-looting",
    craft = "beavers-crafting";
  game.system = { id: "dnd5e", version: "6.1.2" };
  game[craft] = { craft() {} };
  game.modules = new Map([
    [
      gear,
      {
        active: true,
        api: { socketsOf() {}, imbue() {} },
        relationships: { requires: [{ id: looting, compatibility: { minimum: "2.4.0" } }] },
      },
    ],
    [
      looting,
      {
        active: true,
        version: "2.4.0",
        relationships: { requires: [{ id: craft, compatibility: { minimum: "5.5.0" } }] },
      },
    ],
    [craft, { active: true, version: "5.6.0" }],
    ["n-pf2e-rune-display", { active: true }],
    [
      "gm-runic-items",
      { active: true, relationships: { systems: [{ id: "dnd5e", compatibility: { minimum: "7" } }] } },
    ],
  ]);
  const ids = (selected) => enhancements(selected).map((p) => p.id);
  assert.deepEqual(ids(), [gear]);
  assert.deepEqual(ids([]), []);
  assert.deepEqual(ids([gear]), [gear]);
  assert.equal(settings.get("enchanter-" + gear).config, true);
  assert.equal(settings.get("enchanter-sc-simple-sockets").config, false);
  values.set("enableWorkbench", false);
  assert.equal(settings.has("enchanter-" + craft), false);
  values.set("workbench-" + craft, false);
  assert.deepEqual(ids(), [gear]);
  game.modules.get(craft).version = "5.4.0";
  assert.deepEqual(ids(), []);
  assert.equal(enchanters.find((p) => p.id === gear).diagnose().moduleId, craft);
  game.modules.delete(looting);
  assert.equal(enchanters.find((p) => p.id === gear).isActivable(), false);
  game.modules.delete(gear);
  assert.deepEqual(ids(), []);
  game.system.id = "pf2e";
  assert.deepEqual(ids(), ["n-pf2e-rune-display"]);
  values.set("enableEnchanter", false);
  enchanter.activate(host);
  assert.deepEqual(ids(), []);
  assert.equal(hooks.get("render")[0](actor("enchanter-qol")), false);
  assert.equal(hooks.get("render")[0](actor("enchanter")), undefined);
});

test("enchanter reads PF2e etching usage only from a visible pack and separates known runes", async (t) => {
  fixture(t);
  const { game } = globalThis;
  const display = enchanters.find((p) => p.id === "n-pf2e-rune-display");
  const assistant = enchanters.find((p) => p.id === "pf2e-runesmith-assistant");
  const item = { type: "weapon", system: { runes: { property: ["flaming"] } } };
  let requests = 0;
  const pack = {
    index: [{ name: "Flaming", type: "equipment", _id: "stone" }],
    async getDocument(id) {
      requests++;
      assert.equal(id, "stone");
      return {
        img: "fire.webp",
        system: {
          usage: { value: "etched-onto-a-weapon" },
          traits: { value: ["fire", "magical"] },
          description: { value: "Fire damage" },
        },
      };
    },
  };
  game.i18n.has = () => false;
  game.packs = new Map([["pf2e.equipment-srd", pack]]);
  assert.equal((await display.inspect({ item })).details[0].detail, undefined);
  pack.visible = true;
  await display.inspect({ item, summary: true });
  assert.equal(requests, 0);
  const { details } = await display.inspect({ item });
  assert.deepEqual(details, [{ name: "Flaming", applied: true, img: "fire.webp", detail: "Fire damage" }]);
  assert.equal(requests, 1);
  const actor = {
    items: new Map([
      ["a", { name: "Fire", getFlag: () => undefined }],
      ["b", { name: "Ward", getFlag: () => undefined }],
      ["c", { name: "Secret", getFlag: () => ({ hidden: true }) }],
    ]),
    getFlag: () => ({ etched: [{ rune: { id: "b" } }], traced: [{ rune: { id: "a" } }, { rune: { id: "c" } }] }),
  };
  assert.deepEqual(assistant.benefits(actor), [
    { label: "etched", names: ["Ward"] },
    { label: "traced", names: ["Fire"] },
  ]);
});

test("enchanter never reveals an unannounced Ascendant milestone to a player", async (t) => {
  fixture(t);
  const { game } = globalThis;
  game.user.isGM = false;
  const provider = enchanters.find((p) => p.id === "sc-ascendant-items");
  const nextLevel = { requiredXP: 100, milestone: "Reach the summit" };
  const levels = { getActiveLevel: () => ({ value: 2 }), getState: () => ({ currentXP: 80, nextLevel }) };
  game.modules = new Map([[provider.id, { api: { levels } }]]);
  const panel = await provider.inspect({ item: {} });
  assert.equal(panel.facts.length, 2);
  assert.deepEqual(panel.details, []);
  nextLevel.visible = true;
  const visible = await provider.inspect({ item: {} });
  assert.equal(visible.facts.length, 3);
  assert.equal(visible.details[0].detail, "Reach the summit");
  nextLevel.hidden = true;
  assert.deepEqual((await provider.inspect({ item: {} })).details, []);
});

test("enchanter binds an existing item and exact material to one confirmed provider call", async (t) => {
  const { actor, host, values } = fixture(t);
  const { game } = globalThis;
  const station = actor("enchanter-qol"),
    hero = actor("Mira");
  for (const a of [station, hero]) a.uuid = "Actor." + a.id;
  station.getFlag = (scope) => (scope === "item-piles" ? { enabled: true, type: station.id } : undefined);
  host.API.isValidItemPile = (a) => a === station;
  const id = "beavers-imbued-gear";
  const calls = [];
  game.system = { id: "dnd5e" };
  game.user.isGM = false;
  game.modules = new Map([
    ["beavers-crafting", { active: true }],
    ["beavers-looting", { active: true }],
    [
      id,
      {
        active: true,
        api: {
          kinds: [{ id: "might", levels: [1], slot: "weapon" }],
          worthOf: () => 1,
          socketsOf: () => [{ tier: "strong", essence: {} }, { tier: "faint" }],
          imbue(...args) {
            calls.push(args);
            return { item: args[0] };
          },
        },
      },
    ],
  ]);
  const sword = {
    id: "sword",
    parent: hero,
    uuid: hero.uuid + ".Item.sword",
    type: "weapon",
    system: {},
    getFlag: () => undefined,
  };
  const part = (key, identified = true) => ({
    id: key,
    uuid: hero.uuid + ".Item." + key,
    parent: hero,
    name: "Might",
    system: { identified },
    type: "loot",
    getFlag: (s) => (s === id ? { kind: "might", level: 1 } : undefined),
  });
  const one = part("one"),
    two = part("two"),
    hidden = part("hidden", false);
  hero.items = [sword, one, two, hidden];
  hero.items.get = (key) => hero.items.find((i) => i.id === key);
  const dom = new JSDOM();
  const original = globalThis.foundry;
  const document = globalThis.document;
  globalThis.document = dom.window.document;
  let answer = () => false;
  globalThis.foundry = {
    utils: { fromUuidSync: (key) => game.actors.get(key.slice(6)) },
    applications: { api: { DialogV2: { confirm: () => answer() } } },
  };
  t.after(() => {
    dom.window.close();
    globalThis.foundry = original;
    globalThis.document = document;
  });
  sword.system.identified = false;
  assert.equal(session(station, hero, undefined, () => true).targets.length, 0);
  game.user.isGM = true;
  assert.equal(session(station, hero, undefined, () => true).targets.length, 0);
  values.set("allowUnidentifiedEnchanter", true);
  assert.equal(session(station, hero, undefined, () => true).targets.length, 1);
  assert.equal(usableItem(sword, "Workbench"), false);
  values.set("allowUnidentifiedEnchanter", false);
  game.user.isGM = false;
  sword.system.identified = true;
  const visit = session(station, hero, undefined, () => true);
  assert.equal(visit.targets.length, 1);
  const [panel] = await visit.inspect(sword.uuid);
  assert.deepEqual(
    panel.actions[0].materials.map((m) => m.uuid),
    [one.uuid, two.uuid],
  );
  const request = {
    provider: id,
    item: sword.uuid,
    action: panel.actions[0].id,
    material: two.uuid,
    snapshot: JSON.stringify(panel),
  };
  assert.equal(await visit.perform(request), "cancelled");
  assert.equal(await visit.perform({ ...request, material: hidden.uuid }), "changed");
  answer = () => {
    hero.isOwner = false;
    return true;
  };
  assert.equal(await visit.perform(request), "changed");
  hero.isOwner = true;
  answer = () => {
    values.set("enchanter-" + id, false);
    return true;
  };
  assert.equal(await visit.perform(request), "changed");
  values.set("enchanter-" + id, true);
  answer = () => {
    two._stats = { modifiedTime: 1 };
    return true;
  };
  assert.equal(await visit.perform(request), "changed");
  delete two._stats;
  answer = () => true;
  assert.deepEqual(await Promise.all([visit.perform(request), visit.perform(request)]), ["success", "changed"]);
  assert.deepEqual(calls, [[sword.uuid, two.uuid, 1]]);
  assert.deepEqual((await visit.states([sword.uuid]))[sword.uuid].sort(), ["enhanced", "ready"]);
  const provider = enhancements()[0];
  const sockets = enchanters.find((p) => p.id === "sc-simple-sockets");
  assert.equal(permits(station, sockets, "repairGem"), false);
  assert.equal(permits(station, provider, "withdraw"), false);
  const read = station.getFlag;
  let policy = policyFor(station, [provider], [id + ".sheet"]);
  station.getFlag = (scope, key) => (key === "enchanterOperations" ? policy : read(scope, key));
  assert.equal((await visit.inspect(sword.uuid))[0].actions.length, 0);
  assert.equal(await visit.perform(request), "changed");
  const stash = actor("vault");
  stash.uuid = "Actor.vault";
  stash.name = "Armory";
  const stored = { ...part("stored"), parent: stash, uuid: stash.uuid + ".Item.stored" };
  stash.items = [stored];
  stash.items.get = (key) => (key === stored.id ? stored : undefined);
  host.API.isItemPileVault = (a) => a === stash;
  host.API.getActorItems = (a) => a.items;
  policy = policyFor(station, [provider], [id + ".imbue", id + ".withdraw"]);
  const [stock] = await visit.inspect(sword.uuid);
  assert.equal(stock.sheet, false);
  assert.equal(stock.actions[0].materials.at(-1).sourceName, stash.name);
  const transfer = { ...request, material: stored.uuid, snapshot: JSON.stringify(stock) };
  assert.equal(await visit.perform(transfer), "changed");
  answer = () => {
    stash.isOwner = false;
    return true;
  };
  assert.equal(await visit.perform({ ...transfer, withdraw: true }), "changed");
  assert.equal(calls.length, 1);
  // A magical trophy uses the same item review and is excluded if a trophy is already installed.
  const api = game.modules.get(id).api;
  const trophy = { ...part("trophy"), getFlag: () => undefined };
  hero.items.push(trophy);
  api.trophyOf = (i) => (i === trophy ? { id: "claw", slot: "weapon", does: "A visible bonus" } : undefined);
  api.trophyWorth = () => 1;
  assert.equal((await visit.inspect(sword.uuid))[0].actions[0].materials.at(-1).detail, "A visible bonus");
  api.socketsOf = () => [{ tier: "strong", essence: { trophy: "claw" } }, { tier: "faint" }];
  assert.equal(
    (await visit.inspect(sword.uuid))[0].actions[0].materials.some((m) => m.uuid === trophy.uuid),
    false,
  );
});

test("the active GM coordinates shared equipment and only the authenticated owner can release a reservation", async (t) => {
  const { actor } = fixture(t);
  const { game } = globalThis;
  const gm = Object.assign(game.user, { id: "gm", active: true });
  const users = ["one", "two", "visitor"].map((id) => ({ id, active: true, isGM: false }));
  game.users = Object.assign(new Map([gm, ...users].map((u) => [u.id, u])), { activeGM: gm });
  const hero = actor("smith");
  hero.uuid = "Actor.smith";
  hero.testUserPermission = (user, level) => users.slice(0, 2).includes(user) && level === "OWNER";
  const original = globalThis.foundry;
  let counter = 0;
  globalThis.foundry = {
    utils: { fromUuidSync: (id) => (id === hero.uuid ? hero : undefined), randomID: () => String(++counter) },
  };
  registerReservations();
  moduleSocket.activate();
  t.after(() => {
    moduleSocket.unregister("enchanterReservation");
    moduleSocket.deactivate();
    globalThis.foundry = original;
  });
  const query = (user, operation, ticket = null) =>
    globalThis.CONFIG.queries[MODULE_ID + ".enchanterReservation"](
      { uuid: hero.uuid, operation, ticket, user: "one" },
      { user },
    );
  assert.equal(await query("visitor", "acquire"), false);
  const [ticket, second] = await Promise.all([query("one", "acquire"), query("two", "acquire")]);
  assert.equal(typeof ticket, "string");
  assert.equal(second, false);
  assert.equal(await query("two", "release", ticket), false);
  assert.equal(await query("one", "renew", ticket), true);
  assert.equal(await query("one", "release", ticket), true);
  const replacement = await query("two", "acquire");
  assert.notEqual(replacement, ticket);
  assert.equal(await query("two", "release", replacement), true);
});

test("workbench providers coexist and respect station choices, world modes, systems and dependencies", (t) => {
  const { settings, values, host, actor, hooks } = fixture(t);
  const { game } = globalThis;
  workbench.registerSettings();
  assert.equal(settings.get("enableWorkbench").requiresReload, true);
  const stack = settings.get("workbenchStackIngredientsByName");
  assert.equal(stack.scope, "world");
  assert.equal(stack.type, Boolean);
  assert.equal(stack.default, true);
  assert.equal(stack.config, true);
  const view = settings.get("workbenchCraftView");
  assert.equal(view.scope, "world");
  assert.equal(view.default, "workbench");
  assert.deepEqual(Object.keys(view.choices), ["native", "workbench"]);
  assert.equal(settings.has("workbench-hide-crafting-system"), false);
  assert.equal(settings.has("workbench-hide-gm-crafting-system"), false);
  assert.equal(settings.get("workbench-hide-gm-fabricate").default, false);
  assert.equal(settings.get("workbench-hide-fabricate").default, false);
  assert.equal(providers.length, 7);
  game.system = { id: "pf2e", version: "7.0" };
  const opened = [];
  game.modules = new Map([
    ["mastercrafted", { active: true, API: { RecipeBookApplication: { open: (...args) => opened.push(args) } } }],
    ["ripper-system-abstraction", { active: true }],
    ["fabricate", { active: true }],
    ["beavers-crafting", { active: true }],
    ["beavers-system-interface", { active: true }],
    ["crafting-table", { active: true, api: { open() {} } }],
  ]);
  game["beavers-crafting"] = { craft() {} };
  game.fabricate = { api: { getFabricateAppClass: () => ({ show() {} }) } };
  const ids = (selection) => catalog(selection).map((p) => p.id);
  assert.deepEqual(ids(), ["fabricate", "beavers-crafting", "mastercrafted"]);
  assert.equal(catalog(["fabricate"])[0].connect().recipes, undefined);
  assert.deepEqual(catalog(["fabricate"])[0].diagnose().capabilities, ["external"]);
  assert.equal(catalog(["mastercrafted"])[0].diagnose().capabilities.includes("batch"), false);
  assert.equal(catalog(["mastercrafted"])[0].testedVersion, "7.0.5");
  game.fabricate.ready = false;
  assert.deepEqual(ids(), ["beavers-crafting", "mastercrafted"]);
  game.fabricate.ready = true;
  assert.deepEqual(ids([]), []);
  assert.deepEqual(ids(["mastercrafted", "fabricate"]), ["fabricate", "mastercrafted"]);
  assert.deepEqual(opened, []);
  const hero = actor("owner");
  catalog(["mastercrafted"])[0].connect().open({ actor: hero }, undefined, "potion");
  assert.deepEqual(opened, [[hero, "general", "potion"]]);
  game.system.id = "dnd5e";
  game.modules.get("beavers-system-interface").active = false;
  assert.equal(settings.get("workbench-mastercrafted").config, true);
  assert.equal(settings.get("workbench-hide-gm-fabricate").config, true);
  assert.equal(settings.get("workbench-morelord-craftworks").config, false);
  values.set("workbench-mastercrafted", false);
  values.set("workbench-hide-fabricate", true);
  assert.deepEqual(ids(), ["fabricate", "crafting-table"]);
  const dom = new JSDOM();
  globalThis.document = dom.window.document;
  t.after(() => {
    dom.window.close();
    delete globalThis.document;
  });
  applyShortcuts();
  assert.equal(dom.window.document.head.textContent, "");
  values.set("workbench-hide-gm-crafting-table", true);
  applyShortcuts();
  assert.match(dom.window.document.head.textContent, /crafting-table/);
  assert.doesNotMatch(dom.window.document.head.textContent, /data-fabricate-action/);
  game.user.isGM = false;
  assert.equal(settings.get("workbench-fabricate").config, false);
  applyShortcuts();
  assert.match(dom.window.document.head.textContent, /data-fabricate-action/);
  assert.doesNotMatch(dom.window.document.head.textContent, /crafting-table/);
  values.set("workbench-fabricate", false);
  applyShortcuts();
  assert.equal(dom.window.document.head.textContent, "");
  values.set("workbench-fabricate", true);
  game.fabricate.api.getFabricateAppClass = () => {
    throw Error("unavailable");
  };
  assert.deepEqual(ids(), ["crafting-table"]);
  values.set("enableWorkbench", false);
  workbench.activate(host);
  assert.deepEqual(ids(), []);
  assert.equal(hooks.get("render")[0](actor("workbench-qol")), false);
  assert.equal(published(actor("workbench-qol")), false);
  values.set("enableWorkbench", true);
  assert.equal(published(actor("workbench")), false);
  assert.equal(published(actor("workbench-qol")), true);
});

test("workbench previews respect module visibility, fixed ingredients and original recipe durations", async (t) => {
  fixture(t);
  const { game } = globalThis;
  workbench.registerSettings();
  game.system = { id: "dnd5e" };
  game.users = { activeGM: game.user };
  const hero = { type: "character", id: "hero", items: [] };
  const station = { items: [] };
  const recipe = { id: "r", name: "Tonic" };
  const calls = [];
  const prepared = {
    craftingMode: "timed",
    craftingSeconds: 30,
    canCraft: true,
    hasFlexibleIngredients: false,
    result: { name: "Secret product", quantity: 2 },
    playerVisibility: { ingredients: true, craftingCheck: true },
    resolution: { rollRequired: true, checkLabel: "Arcana", check: { dc: 15 } },
    ingredientRows: [{ name: "Quartz", quantity: 6 }],
  };
  const api = {
    knowledge: { knownRecipes: (actor) => (actor === hero ? [recipe] : []) },
    crafting: {
      prepareRecipeForActor: () => prepared,
      requestCraft: async (...args) => {
        calls.push(args);
        return { outcome: "success" };
      },
    },
  };
  game.modules = new Map([
    ["dnd5e-crafting-core", { active: true, api }],
    ["crafting-table", { active: true, api: { open() {} } }],
  ]);
  const read = (id) => catalog([id])[0].connect().recipes({ actor: hero, station })[0].preview();
  const core = () => read("dnd5e-crafting-core");
  assert.equal(core().check, "Arcana");
  assert.equal(core().ingredients[0].name, "Quartz");
  assert.equal(core().ingredients[0].quantity, undefined);
  assert.equal(core().ingredients[0].available, undefined);
  assert.equal(core().dc, undefined);
  assert.equal(core().result, undefined);
  assert.equal(core().duration, undefined);
  prepared.playerVisibility.craftingDC = true;
  prepared.playerVisibility.craftingTime = true;
  prepared.playerVisibility.ingredients = false;
  assert.equal(core().dc, 15);
  assert.equal(core().duration, "30 s");
  assert.equal(core().ingredients, undefined);
  assert.deepEqual(calls, []);
  assert.equal(await core().start(), "started");
  assert.deepEqual(calls, [[hero, "r"]]);
  api.crafting.isBusy = () => true;
  api.crafting.job = () => ({ recipeId: "other" });
  assert.equal(core().inProgress, false);
  api.crafting.job = () => ({ recipeId: recipe.id });
  assert.equal(core().inProgress, true);
  assert.equal(core().start, undefined);
  api.crafting.isBusy = () => false;
  prepared.hasFlexibleIngredients = true;
  assert.equal(core().start, undefined);
  prepared.craftingMode = "project";
  assert.equal(core().duration, undefined);
  assert.equal(core().start, undefined);
  const data = { isRecipe: true, time: "7 hours", craftingMethods: [{ toolName: "Tools", dc: 14 }] };
  hero.items.push({ uuid: "item", name: "Tonic", getFlag: (scope) => (scope === "crafting-table" ? data : undefined) });
  const table = read("crafting-table");
  assert.equal(table.duration, "7 hours");
  assert.equal(table.dc, 14);
  assert.equal(table.start, undefined);
  data.recipeId = "r";
  data.craftingMethods.push({ toolName: "Hammer", dc: 17 });
  hero.getFlag = () => [
    { recipeId: "other", workedHours: 3 },
    { recipeId: "r", workedHours: 0 },
  ];
  assert.equal(read("crafting-table").inProgress, false);
  hero.getFlag = () => [{ recipeId: "r", workedHours: 1 }];
  assert.equal(read("crafting-table").inProgress, true);
  assert.deepEqual(read("crafting-table").checks, [
    { name: "Tools", dc: 14, alternative: false },
    { name: "Hammer", dc: 17, alternative: true },
  ]);
});

test("workbench translates only native ingredient debits to fresh, physical stacks", async (t) => {
  const { host, values } = fixture(t);
  const old = globalThis.foundry;
  t.after(() => {
    if (old) globalThis.foundry = old;
    else delete globalThis.foundry;
  });
  const writes = [];
  globalThis.foundry = {
    utils: { Collection: Map, hasProperty: () => true },
    documents: {
      modifyBatch: async (ops) => {
        writes.push(ops);
        return ops.map((op) => op.ids ?? op.updates);
      },
    },
  };
  host.API.ITEM_QUANTITY_ATTRIBUTE = "system.quantity";
  host.API.getItemQuantity = (item) => item.system.quantity;
  const part = { name: "Ore", itemUuid: "Item.Base", quantity: 3 };
  const ore = (id, name, source) => ({
    id,
    uuid: "Actor.Hero.Item." + id,
    name,
    system: { quantity: 2 },
    _stats: { duplicateSource: source },
    getFlag: (_key, field) => field === "pending" && id === "pending",
    clone(changes) {
      return { ...this, ref: changes["flags.core.sourceId"], system: { quantity: changes["system.quantity"] ?? 2 } };
    },
  });
  const items = [
    ore("copy", "Ore", "Item.Other"),
    ore("base", "Ore", part.itemUuid),
    ore("near", "Oré"),
    ore("pending", "Ore"),
  ];
  items.get = (id) => items.find((item) => item.id === id);
  const actor = Object.defineProperty({ isOwner: true }, "items", { value: items });
  const view = stackedInventory(actor, [part]);
  assert.equal(view.items.get("base").system.quantity, 4);
  assert.equal(view.items.get("base").ref, part.itemUuid);
  assert.equal(view.items.has("copy"), false);
  assert.equal(view.items.get("near"), items[2]);
  assert.equal(view.items.has("pending"), false);
  const strict = { ...part, available: 2, sourceRequired: true };
  assert.deepEqual(nativeRequirements(actor, [strict]), [{ ...strict, namedStock: 4 }]);
  assert.equal(withInventory(actor, [strict])[0].available, 2);
  assert.equal(items[0].ref, undefined);
  assert.equal(items[1].system.quantity, 2);
  assert.deepEqual(writes, []);
  await view.updateEmbeddedDocuments("Item", [{ _id: "base", "system.quantity": 1 }]);
  assert.deepEqual(
    writes[0].map((op) => op.updates ?? op.ids),
    [[{ _id: "copy", "system.quantity": 1 }], ["base"]],
  );
  await assert.rejects(view.deleteEmbeddedDocuments("Item", ["base"]));
  const depleted = stackedInventory(actor, [part]);
  await depleted.deleteEmbeddedDocuments("Item", ["base"]);
  assert.deepEqual(writes[1][0].ids, ["base", "copy"]);
  const stale = stackedInventory(actor, [part]);
  items[0].system.quantity = 1;
  await assert.rejects(stale.deleteEmbeddedDocuments("Item", ["base"]));
  assert.equal(writes.length, 2);
  const world = ore("world", "Ore", undefined);
  world.system.quantity = 5;
  const single = { isOwner: true, items: [world] };
  single.items.get = (id) => single.items.find((i) => i.id === id);
  const projected = stackedInventory(single, [part]);
  assert.equal(projected.items.get("world").ref, part.itemUuid);
  assert.equal(world.ref, undefined);
  assert.equal(stackedInventory(single, [strict]), single);
  assert.equal(stackedInventory(single, [part], [{ name: "Ore" }]), single);
  assert.equal(withInventory(single, [part])[0].available, 5);
  await projected.updateEmbeddedDocuments("Item", [{ _id: "world", "system.quantity": 3 }]);
  assert.deepEqual(writes.at(-1)[0].updates, [{ _id: "world", "system.quantity": 3 }]);

  // First merge 2 foreign units into 5 native ones, choosing the foreign version.
  // The receiving document still has the recipe's UUID but the first lot does not.
  host.API.canItemStack = () => true;
  const native = ore("native", "Ore", part.itemUuid);
  native.system.quantity = 5;
  const merged = mergeUpdates(ore("incoming", "Ore", "Item.Other"), native, single, 2);
  native.flags = { [MODULE_ID]: { stack: merged[stackPath] } };
  native.system.quantity = 7;
  const mixed = { isOwner: true, items: [native] };
  mixed.items.get = (id) => mixed.items.find((i) => i.id === id);
  assert.equal(withInventory(mixed, [part])[0].available, 7);
  const mixedView = stackedInventory(mixed, [part]);
  await mixedView.updateEmbeddedDocuments("Item", [{ _id: "native", "system.quantity": 4 }]);
  const remainder = writes.at(-1)[0].updates[0];
  assert.equal(remainder["system.quantity"], 4);
  assert.deepEqual(remainder[stackPath].origins, [
    { uuid: "Item.Other", quantity: 2 },
    { uuid: part.itemUuid, quantity: 2 },
  ]);
  assert.equal(native.system.quantity, 7);
  assert.deepEqual(
    native.flags[MODULE_ID].stack.origins.map((row) => row.quantity),
    [2, 5],
  );

  // Exact quantities across both stacks must be used before any substitute.
  mixed.items.push(ore("second", "Ore", part.itemUuid));
  const multiple = stackedInventory(mixed, [part]);
  await multiple.updateEmbeddedDocuments("Item", [{ _id: "native", "system.quantity": 3 }]);
  assert.deepEqual(writes.at(-1)[0].updates, [
    {
      _id: "native",
      "system.quantity": 2,
      [stackPath]: { preferredSource: "Item.Other", origins: [{ uuid: "Item.Other", quantity: 2 }] },
    },
    { _id: "second", "system.quantity": 1 },
  ]);
  values.set("workbenchStackIngredientsByName", false);
  assert.equal(stackedInventory(single, [part]), single);
  assert.equal(stackedInventory(actor, [part]), actor);
  assert.deepEqual(nativeRequirements(actor, [strict]), [strict]);
});

test("workbench distinguishes exact stock from looser provider totals and type restrictions", async (t) => {
  const { host, values } = fixture(t);
  const { game } = globalThis;
  const oldFoundry = globalThis.foundry;
  const oldSystem = globalThis.beaversSystemInterface;
  t.after(() => {
    globalThis.foundry = oldFoundry;
    globalThis.beaversSystemInterface = oldSystem;
  });
  globalThis.foundry = { utils: { hasProperty: () => true } };
  host.API.ITEM_QUANTITY_ATTRIBUTE = "system.quantity";
  host.API.getItemQuantity = (item) => item.system.quantity;
  host.API.canItemStack = () => true;
  const ore = (name, uuid, quantity) => ({ name, uuid, type: "loot", system: { quantity }, getFlag() {} });
  const stock = ore("Ore", "Item.Local", 5);
  const mystery = ore("Ore", "Item.Base", 3);
  mystery.system.identified = false;
  const restricted = { items: [stock, mystery] };
  const requirement = { name: "Ore", itemUuid: mystery.uuid, quantity: 3, available: 8 };
  assert.equal(withInventory(restricted, [requirement])[0].available, 5);
  assert.equal(withInventory({ items: [mystery] }, [requirement], false)[0].available, 0);
  const preview = () => ({ ingredients: [requirement], start: () => assert.fail("Cannot spend an unknown item") });
  const [protectedRecipe] = protectRecipes(restricted, [{ preview, prepare: async () => preview() }]);
  assert.equal(protectedRecipe.preview().blocked, true);
  assert.equal(protectedRecipe.preview().ingredients[0].available, 5);
  assert.equal((await protectedRecipe.prepare()).start, undefined);
  assert.deepEqual(protectExperiments(restricted, [{ components: [requirement, { name: "Wood" }] }])[0].components, [
    { name: "Wood" },
  ]);
  values.set("allowUnidentifiedWorkbench", true);
  assert.equal(withInventory(restricted, [requirement])[0].available, 8);
  assert.equal(usableItem(mystery, "Enchanter"), false);
  values.set("allowUnidentifiedWorkbench", false);
  const merge = mergeUpdates(ore("Ore", "Item.Other", 2), stock, {}, 2);
  stock.flags = { [MODULE_ID]: { stack: merge[stackPath] } };
  stock.system.quantity = 7;
  const actor = {
    id: "smith",
    uuid: "Actor.smith",
    items: [stock, ore("ore", "Item.Lower", 4), ore("Oré", "Item.Accent", 1)],
  };
  const part = { name: "Ore", itemUuid: "Item.Base", quantity: 3 };
  assert.deepEqual(nativeRequirements(actor, [{ ...part, available: 11 }]), [
    { ...part, available: 7, broaderMatch: true },
  ]);
  assert.equal(nativeRequirements(actor, [{ ...part, available: 0, sourceRequired: true }])[0].namedStock, 7);
  game.modules = new Map(
    ["fabricate", "beavers-crafting", "beavers-system-interface"].map((id) => [id, { active: true }]),
  );
  const station = {
    items: [
      { name: "Smelt", uuid: "Item.Smelt", getFlag: (scope) => (scope === "beavers-crafting" ? "Recipe" : undefined) },
    ],
  };
  const ingredient = { ...part, need: 3, have: 11 };
  let recovery = false;
  game.fabricate = {
    api: { getFabricateAppClass: () => ({ show() {} }) },
    listCraftingForActor: () => ({
      selectedActorId: actor.id,
      summaries: [{ id: "smelt", name: "Smelt", systemId: "smithing" }],
    }),
    hydrateCraftingRecipe: () => ({
      id: "smelt",
      modeToken: "simple",
      stepCount: 1,
      browseStatus: "available",
      redaction: { redacted: false },
      ingredientSets: [{ id: "set", craftability: { canCraft: true, ingredientStates: [ingredient] } }],
    }),
    getJournalRunAuthorityAvailability: () => ({ reason: recovery ? "recovery-required" : undefined }),
    craftRecipe: () => assert.fail("A preview cannot consume the stack"),
  };
  const fabricator = catalog(["fabricate"])[0].connect();
  game.fabricate.getCraftingSystemManager = () => ({
    getSystem: () => ({ recipeItemDefinitions: [{ id: "book", recipeIds: ["smelt"] }] }),
  });
  mystery.getFlag = (module, key) => (module === "fabricate" && key === "recipeItemDefinitionId" ? "book" : undefined);
  actor.items.push(mystery);
  assert.deepEqual(fabricator.recipes({ actor, station }), []);
  actor.items.pop();
  const recipe = fabricator.recipes({ actor, station })[0];
  assert.equal(recipe.preview().ingredients[0].available, 7);
  assert.equal(recipe.preview().start, undefined);
  ingredient.have = 7;
  assert.equal(typeof recipe.preview().start, "function");
  recovery = true;
  assert.equal(recipe.preview().start, undefined);
  assert.equal(recipe.preview().hint, "fabricateRecovery");
  const cost = { kind: "item", qty: 3, ref: part.itemUuid, name: "Ore", data: { component: { itemType: "loot" } } };
  game["beavers-crafting"] = { craft() {}, recipeOf: () => ({ kind: "recipe", costs: [{ options: [cost] }] }) };
  globalThis.beaversSystemInterface = {
    itemListComponentFind(items, component) {
      assert.deepEqual(items, [stock]);
      return { quantity: items[0].type === component.itemType ? 7 : 0 };
    },
  };
  const [beaver] = await catalog(["beavers-crafting"])[0].connect().recipes({ actor, station });
  assert.equal(beaver.preview().ingredients[0].available, 7);
  cost.data.component.itemType = "equipment";
  assert.equal(beaver.preview().ingredients[0].available, 0);
  assert.equal(beaver.preview().ingredients[0].namedStock, 7);
  values.set("workbenchStackIngredientsByName", false);
  assert.equal(nativeRequirements(actor, [{ ...part, available: 11 }])[0].available, 11);
});

test("item stacking reviews exact sources, merges compatible flags and spends a finite quantity per origin", async (t) => {
  const { host, values } = fixture(t);
  host.API.getItemQuantity = (i) => i.system.quantity;
  host.API.canItemStack = () => true;
  values.set("confirmItemStacking", false);
  const incoming = {
    id: "one",
    uuid: "Actor.A.Item.one",
    type: "loot",
    name: "Ore",
    system: { quantity: 5 },
    flags: { a: { color: "red" } },
  };
  const other = {
    ...incoming,
    id: "two",
    uuid: "Actor.B.Item.two",
    system: { quantity: 2 },
    flags: { b: { name: "B" }, "item-piles": { item: { x: 1 } } },
  };
  const target = { items: [other] };
  target.items.get = (id) => target.items.find((i) => i.id === id);
  const lines = [{ item: incoming, amount: 3 }];
  assert.deepEqual((await review(target, lines, [{ ...other, id: "third" }])).get(0), { destination: null });
  for (const item of [
    { ...incoming, system: { quantity: 5, identified: false } },
    { ...incoming, system: { quantity: 5, identification: { status: "misidentified" } } },
    { ...incoming, flags: { "dh-unidentified": { identified: false, maskedName: "Parcel" } } },
  ]) {
    assert.equal(unidentified(item), true);
    assert.equal(mergeUpdates(item, other, target, 2), undefined);
    assert.equal(mergeUpdates(other, item, target, 1), undefined);
    assert.equal((await review(target, [{ item, amount: 2 }])).size, 0);
    assert.notEqual(publicItem(item).name, "Ore");
  }
  const pf = {
    system: { identification: { status: "unidentified", unidentified: { name: "Ring" } } },
    setIdentificationStatus(status) {
      this.system.identification.status = status;
    },
  };
  const system = globalThis.game.system;
  globalThis.game.system = { id: "pf2e" };
  assert.equal(publicItem(pf).name, "Ring");
  await providerFor(pf).identify(pf);
  assert.equal(unidentified(pf), false);
  globalThis.game.system = system;
  const plan = await review(target, lines);
  assert.equal(plan.get(0).variant, "incoming");
  assert.equal(resolveChoice(target, incoming, plan.get(0), 3), other);
  const result = mergeUpdates(incoming, other, target, 3);
  assert.equal(result["flags.a.color"], "red");
  assert.deepEqual(Object.keys(result), ["flags.a.color", stackPath]);
  assert.equal(result[stackPath].preferredSource, incoming.uuid);
  assert.deepEqual(
    result[stackPath].origins.map((r) => r.quantity),
    [3, 2],
  );
  const combined = { ...other, system: { quantity: 5 }, flags: { [MODULE_ID]: { stack: result[stackPath] } } };
  assert.deepEqual(
    portion(combined, 5, 4).taken.origins.map((r) => r.quantity),
    [3, 1],
  );
  assert.equal(needsReview(combined, incoming, 2), false);
  assert.equal(needsReview(combined, incoming, 4), true);
  assert.deepEqual(debitHistory(combined, 5, 2, other.uuid)[stackPath].origins, [{ uuid: incoming.uuid, quantity: 3 }]);
  assert.equal(compare(incoming, { ...other, flags: { a: { color: "blue" } } }, target).reason, "conflict");
  assert.equal(compare(incoming, { ...other, effects: [{}] }, target).reason, "protected");
  assert.equal(compare(incoming, { ...other, type: "weapon" }, target).reason, "type");
  other.system.quantity = 4;
  assert.throws(() => resolveChoice(target, incoming, plan.get(0), 3));
  assert.equal((await review(target, [{ item: { ...incoming, name: "Oré" }, amount: 1 }])).size, 0);
  assert.equal((await review({ items: [] }, [...lines, { item: other, amount: 1 }])).get(1).incoming, 0);
  values.set("enableItemStacking", false);
  assert.equal((await review(target, lines)).size, 0);
});

test("the selected stack variant controls the preview and item fields, with mandatory compatible flag merging", async (t) => {
  const { host, values } = fixture(t);
  host.API.getItemQuantity = (i) => i.system.quantity;
  host.API.canItemStack = () => true;
  // A preference from an older world must have no effect.
  values.set("preserveStackFlags", false);
  const item = {
    id: "a",
    uuid: "Item.a",
    type: "loot",
    name: "Gem",
    img: "a.webp",
    system: {
      quantity: 3,
      price: { value: 3, denomination: "gp" },
      description: { value: "A" },
      weight: 2,
      rarity: "rare",
      equipped: false,
    },
    flags: { craft: { a: true } },
  };
  const existing = {
    ...item,
    id: "b",
    uuid: "Item.b",
    img: "b.webp",
    system: {
      quantity: 5,
      price: { value: 2, denomination: "gp" },
      description: { value: "B" },
      weight: 1,
      rarity: "common",
    },
    flags: { craft: { b: true } },
  };
  const target = { name: "Vault", items: [existing] };
  target.items.get = (id) => target.items.find((i) => i.id === id);
  const dom = new JSDOM();
  const oldDocument = globalThis.document,
    oldFoundry = globalThis.foundry;
  t.after(() => {
    globalThis.document = oldDocument;
    globalThis.foundry = oldFoundry;
    dom.window.close();
  });
  globalThis.document = dom.window.document;
  const wait = async ({ buttons, render }) => {
    const { document } = dom.window;
    document.body.innerHTML = '<form><div class="dialog-content"></div></form>';
    render(null, { element: document.body });
    const content = document.querySelector(".qol-stack-review");
    const result = content.querySelector(".qol-stack-result");
    assert.match(result.textContent, /2 gp/);
    assert.doesNotMatch(result.textContent, /3 gp/);
    assert.match(result.textContent, /Stacking.lowest/);
    assert.equal(result.querySelector("img").getAttribute("src"), "a.webp");
    assert.ok(!content.textContent.includes("moduleFlags"));
    content.querySelector(".qol-stack-cards label:last-child").click();
    assert.match(result.textContent, /2 gp/);
    assert.equal(result.querySelector("img").getAttribute("src"), "b.webp");
    return buttons.find((b) => b.action === "stack").callback();
  };
  globalThis.foundry = { applications: { api: { DialogV2: { wait } } } };
  const decision = (await review(target, [{ item, amount: 3 }])).get(0);
  assert.equal(decision.variant, "existing");
  const kept = mergeUpdates(item, existing, target, 3, decision);
  assert.deepEqual(Object.keys(kept), ["flags.craft.a", stackPath]);
  assert.equal(kept[stackPath].preferredSource, existing.uuid);
  assert.deepEqual(
    kept[stackPath].origins.map((r) => r.quantity),
    [5, 3],
  );
  const chosen = mergeUpdates(item, existing, target, 3, { variant: "incoming" });
  assert.equal(chosen["flags.craft.a"], true);
  assert.equal(chosen[stackPath].preferredSource, item.uuid);
  assert.ok(!("system.price" in chosen));
  assert.equal(chosen["system.weight"], 2);
  assert.equal(chosen["system.rarity"], "rare");
  assert.equal(chosen["system.description.value"], "A");
  assert.equal(chosen.img, "a.webp");
  assert.ok(!("system.quantity" in chosen));
  assert.ok(!("system.equipped" in chosen));
  assert.equal(mergeUpdates(item, existing, target, 3, { variant: "invalid" }), undefined);
  assert.equal(existing.system.price.value, 2);
});

test("item stacking keeps the lower unit price with either card and only converts known currencies", (t) => {
  const { host } = fixture(t);
  Object.assign(host.API, {
    canItemStack: () => true,
    getItemQuantity: (item) => item.system.quantity,
    ITEM_PRICE_ATTRIBUTE: "system.price.value",
    CURRENCIES: [
      { data: { path: "system.currency.gp" }, exchangeRate: 1 },
      { data: { path: "system.currency.sp" }, exchangeRate: 0.1 },
    ],
  });
  const gem = (id, price) => ({ id, uuid: "Item." + id, type: "loot", name: "Gem", system: { quantity: 2, price } });
  const merge = (a, b, variant) => mergeUpdates(gem("a", a), gem("b", b), {}, 1, { variant });
  const silver = { value: 15, denomination: "sp" };
  const gold = { value: 2, denomination: "gp" };
  for (const variant of ["existing", "incoming"]) {
    assert.deepEqual(merge(silver, gold, variant)["system.price"], silver);
    assert.ok(!("system.price" in merge(gold, silver, variant)));
    assert.equal(merge(0, 4, variant)["system.price"], 0);
    assert.ok(!("system.price" in merge(4, 0, variant)));
    assert.equal(merge(3, undefined, variant)["system.price"], 3);
    assert.ok(!("system.price" in merge(null, 3, variant)));
    assert.ok(!("system.price" in merge({ value: 1, denomination: "token" }, gold, variant)));
    assert.ok(!("system.price" in merge(-1, 3, variant)));
    assert.ok(!("system.price" in merge("1d6", 3, variant)));
    assert.deepEqual(merge({ value: { sp: 30 }, per: 2 }, { value: { gp: 2 } }, variant)["system.price"], {
      value: { gp: 0, sp: 30 },
      per: 2,
    });
  }
  host.API.ITEM_PRICE_ATTRIBUTE = "system.cost";
  const a = gem("a", 9),
    b = gem("b", 6);
  a.system.cost = 2;
  b.system.cost = 4;
  const updates = mergeUpdates(a, b, {}, 1, { variant: "existing" });
  assert.equal(updates["system.cost"], 2);
  assert.ok(!("system.price" in updates));
});

test("workbench storage respects the selected actor, withdrawal grants, bank ownership and hours", (t) => {
  const { host, actor, values } = fixture(t);
  const { game } = globalThis;
  Object.assign(game.user, { id: "p", uuid: "User.p", isGM: false });
  const hero = { uuid: "Actor.smith", isOwner: true };
  const other = { uuid: "Actor.mage", isOwner: true };
  const bank = Object.assign(actor("banker-qol"), { name: "Harbor Bank" });
  const link = { bankerActorId: bank.id, vaultUserId: game.user.id };
  let closed = false;
  globalThis.Hooks.call = (_hook, service) => service !== bank || !closed;
  const reads = [];
  host.API.isItemPileVault = (v) => v.data.enabled;
  host.API.getActorItems = (v) => {
    reads.push(v.id);
    return v.items;
  };
  const gem = (hidden = false) => ({ name: "Gem", getFlag: (_s, key) => (key === "item" ? { hidden } : undefined) });
  const vault = (name, uuid, flags = {}) => {
    const data = {
      enabled: true,
      type: "vault",
      restrictVaultAccess: true,
      vaultAccess: [{ uuid, items: { withdraw: true } }],
    };
    return Object.assign(actor(name), {
      name,
      uuid: "Actor." + name,
      flags,
      data,
      isOwner: false,
      items: [gem()],
      getFlag: () => data,
    });
  };
  const stash = vault("Shared", hero.uuid);
  stash.items.push(gem(), gem(true), { ...gem(), name: "Dust" }, { ...gem(), isIdentified: false });
  vault("Mage", other.uuid);
  vault("Deposit only", hero.uuid).data.vaultAccess[0].items.withdraw = false;
  vault("Invisible", hero.uuid).data.vaultAccess[0].view = false;
  const account = vault("Box", game.user.uuid, { [MODULE_ID]: { bankVault: link } });
  vault("Old", game.user.uuid, { item_piles_bankers: link });
  vault("Foreign", game.user.uuid, { [MODULE_ID]: { bankVault: { ...link, vaultUserId: "other" } } });
  const materials = [{ name: "Gem", available: 1, quantity: 4 }, { name: "Dust" }];
  const read = (who = hero) =>
    storedMaterials(who, materials)?.map(({ name, counts }) => ({ name, amount: counts.get("Gem") }));
  assert.deepEqual(read(), [
    { name: "Harbor Bank · Box", amount: 1 },
    { name: "Harbor Bank · Old", amount: 1 },
    { name: "Shared", amount: 2 },
  ]);
  assert.deepEqual(reads, ["Shared", "Box", "Old"]);
  account.flags[MODULE_ID].offerMaterials = false;
  assert.deepEqual(
    read().map((v) => v.name),
    ["Harbor Bank · Old", "Shared"],
  );
  bank.flags = { [MODULE_ID]: { offerMaterials: false } };
  assert.deepEqual(read(), [{ name: "Shared", amount: 2 }]);
  stash.flags[MODULE_ID] = { offerMaterials: false };
  assert.equal(read(), undefined);
  assert.deepEqual(read(other), [{ name: "Mage", amount: 1 }]);
  bank.flags[MODULE_ID].offerMaterials = true;
  assert.deepEqual(read(), [{ name: "Harbor Bank · Old", amount: 1 }]);
  account.flags[MODULE_ID].offerMaterials = true;
  stash.flags[MODULE_ID].offerMaterials = true;
  assert.equal(read().length, 3);
  stash.items.forEach((item, index) => Object.assign(item, { id: "gem" + index, parent: stash }));
  stash.items.get = (id) => stash.items.find((item) => item.id === id);
  const plan = (parts) => storedMaterials(hero, parts, true, stash.uuid)?.[0]?.plan;
  assert.deepEqual(plan(materials).outstanding, [["Gem", 1]]);
  const genuine = { name: "Gem", itemUuid: "Item.Ruby", available: 0, quantity: 1 };
  const glass = { ...genuine, itemUuid: "Item.Glass" };
  stash.items[0]._stats = { duplicateSource: glass.itemUuid };
  stash.items[1]._stats = { compendiumSource: genuine.itemUuid };
  assert.deepEqual(materialGroups([genuine, glass])[0].parts, [{ ...genuine, quantity: 2 }]);
  assert.deepEqual(plan([genuine, glass]).totals, [["Gem", 2]]);
  assert.deepEqual(
    plan([{ ...genuine, quantity: 2 }]).lines.map((l) => l._id),
    ["gem1", "gem0"],
  );
  assert.equal(plan([{ ...genuine, name: "gem", itemUuid: "Item.Other" }]), undefined);
  assert.equal(plan([{ ...genuine, itemUuid: false }]), undefined);
  const stock = { ...hero, items: stash.items };
  assert.equal(withInventory(stock, [genuine])[0].available, 2);
  assert.equal(withInventory(stock, [genuine], false)[0].available, 1);
  values.set("workbenchStackIngredientsByName", false);
  assert.equal(materialGroups([genuine, glass]).length, 2);
  assert.deepEqual(
    plan([genuine]).lines.map((l) => l._id),
    ["gem1"],
  );
  assert.equal(plan([{ ...genuine, itemUuid: "Item.Emerald" }]), undefined);
  assert.equal(plan([{ ...genuine, itemUuid: false }]), undefined);
  assert.equal(plan(materials), undefined);
  const copies = { ...hero, items: [stash.items[0]] };
  assert.deepEqual(
    withInventory(copies, [genuine, glass]).map((p) => p.available),
    [0, 1],
  );
  const readStock = (parts) => storedMaterials(hero, parts, true, stash.uuid)?.[0];
  assert.equal(readStock([genuine, glass]).amount, 2);
  assert.deepEqual(plan([genuine, glass]).totals, [
    ["Gem", 1],
    ["Gem", 1],
  ]);
  assert.equal(readStock([genuine, glass]).coverage, "full");
  assert.equal(readStock([{ ...genuine, quantity: 2 }]).coverage, "partial");
  assert.equal(readStock([{ ...genuine, quantity: 2, available: 1 }]).coverage, "full");
  delete stash.items[0]._stats;
  delete stash.items[1]._stats;
  assert.equal(plan([genuine, glass]), undefined);
  stash.items[0].uuid = "Actor.Shared.Item.First";
  stash.items[1].uuid = "Actor.Shared.Item.Second";
  assert.equal(plan([genuine]), undefined);
  assert.equal(plan(materials), undefined);
  assert.equal(plan([{ ...genuine, itemUuid: stash.items[0].uuid }]).lines[0]._id, "gem0");
  delete stash.items[0].uuid;
  delete stash.items[1].uuid;
  const cost = { name: "Gem", available: 2, quantity: 2 };
  assert.deepEqual(plan([cost, cost]).totals, [["Gem", 2]]);
  assert.equal(cost.quantity, 2);
  assert.equal(plan([materials[0], { name: "Dust", quantity: 2, available: 0, alternative: true }]), undefined);
  assert.equal(plan([{ ...materials[0], quantity: 1.5 }]), undefined);
  stash.items[0].system = { container: "bag" };
  stash.items[1].getFlag = (scope, key) => scope === MODULE_ID && key === "pending";
  assert.equal(plan(materials), undefined);
  stash.items[1].getFlag = gem().getFlag;
  delete stash.items[0].system;
  assert.equal(
    storedMaterials(hero, materials).some((v) => v.counts.has("Dust")),
    false,
  );
  closed = true;
  assert.deepEqual(read(), [{ name: "Shared", amount: 2 }]);
  assert.deepEqual(read(other), [{ name: "Mage", amount: 1 }]);
  closed = false;
  values.set("enableBankers", false);
  stash.data.vaultAccess = [];
  assert.equal(read(), undefined);
  assert.equal(storedMaterials(other, []), undefined);
  assert.equal(read({ ...other, isOwner: false }), undefined);
});

test("the active GM validates journal links for the caller and serializes repeated requests", async (t) => {
  const { host, actor } = fixture(t);
  const { game } = globalThis;
  workbench.registerSettings();
  game.system = { id: "dnd5e" };
  game.modules = new Map([
    ["mastercrafted", { active: true, API: { RecipeBookApplication: { open: () => assert.fail() } } }],
    ["ripper-system-abstraction", { active: true }],
  ]);
  const gm = Object.assign(game.user, { id: "gm", active: true });
  const player = { id: "player", active: true, isGM: false };
  game.users = Object.assign(
    new Map([
      [gm.id, gm],
      [player.id, player],
    ]),
    { activeGM: gm },
  );
  const observer = (user, level) => (user === gm || user === player) && level === "OBSERVER";
  const page = {
    uuid: "JournalEntry.Book.JournalEntryPage.P1",
    name: "Runic shield",
    type: "mastercrafted.mastercrafted",
    testUserPermission: observer,
  };
  const book = { name: "Armorer", pages: [page], testUserPermission: observer };
  game.journal = [book];
  const station = actor("workbench-qol");
  const hero = actor("Mira");
  for (const doc of [station, hero]) doc.uuid = "Actor." + doc.id;
  hero.testUserPermission = (user, level) => user === player && level === "OWNER";
  host.API.isValidItemPile = (doc) => doc === station;
  const flags = { workbenchDeposits: false, availableOnAllScenes: true };
  const getFlag = station.getFlag;
  station.getFlag = (scope, key) => (scope === MODULE_ID ? flags[key] : getFlag(scope, key));
  station.setFlag = async (scope, key, value) => {
    assert.equal(scope, MODULE_ID);
    assert.equal(key, "workbenchLinks");
    flags[key] = value;
    return station;
  };
  const original = globalThis.foundry;
  globalThis.foundry = { utils: { fromUuidSync: (id) => game.actors.get(id.slice(6)) } };
  registerLinks();
  moduleSocket.activate();
  t.after(() => {
    moduleSocket.unregister("workbenchLink");
    moduleSocket.deactivate();
    if (original) globalThis.foundry = original;
    else delete globalThis.foundry;
  });
  const request = (changes = {}, user = player) =>
    globalThis.CONFIG.queries[MODULE_ID + ".workbenchLink"](
      {
        stationId: station.uuid,
        actorId: hero.uuid,
        provider: "mastercrafted",
        recipeId: page.uuid,
        remove: false,
        ...changes,
      },
      { user: user.id },
    );
  assert.equal(await request(), false);
  flags.workbenchDeposits = true;
  assert.equal(await request({ actorId: station.uuid }), false);
  assert.equal(await request({ recipeId: "missing" }), false);
  book.testUserPermission = (user) => user === gm;
  assert.equal(await request(), false);
  book.testUserPermission = observer;
  page.testUserPermission = (user) => user === gm;
  assert.equal(await request(), false);
  page.testUserPermission = observer;
  flags.workbenchProviders = [];
  assert.equal(await request(), false);
  flags.workbenchProviders = ["mastercrafted"];
  assert.deepEqual(await Promise.all([request(), request()]), [true, false]);
  assert.deepEqual(linksOf(station), [{ provider: "mastercrafted", recipeId: page.uuid }]);
  assert.equal(await request({ remove: true }), false);
  flags.workbenchDeposits = false;
  assert.equal(await request({ remove: true }, gm), true);
  assert.deepEqual(linksOf(station), []);
});

test("station recipes are projections of external data and Beaver receives the crafter and native UUID only on dispatch", async (t) => {
  fixture(t);
  const { game } = globalThis;
  workbench.registerSettings();
  game.modules = new Map(
    ["beavers-crafting", "beavers-system-interface", "fabricate"].map((id) => [id, { active: true }]),
  );
  const calls = [];
  const definitions = {
    share: {
      kind: "recipe",
      requires: [{ options: [{ qty: 1, name: "Kit" }] }],
      costs: [{ options: [{ qty: 2, name: "Iron" }] }],
    },
    learned: { kind: "blueprint" },
    hidden: { kind: "recipe" },
    other: { kind: "recipe", activation: ["token"] },
  };
  game["beavers-crafting"] = { recipeOf: (id) => definitions[id], craft: (...args) => calls.push(args) };
  const station = {
    items: Object.keys(definitions).map((uuid) =>
      Object.freeze({
        uuid,
        name: uuid,
        getFlag: (scope, key) => {
          if (scope === "item-piles") return { hidden: uuid === "hidden" };
          if (scope === "beavers-crafting" && key === "subtype") return "Recipe";
          if (scope === "fabricate" && key === "roles") return { smithing: { recipeItemDefinitionId: "book" } };
        },
      }),
    ),
  };
  const actor = { uuid: "Actor.hero", id: "hero", items: [] };
  const original = JSON.stringify(definitions);
  const beaver = catalog(["beavers-crafting"])[0].connect();
  const entries = await beaver.recipes({ station, actor });
  assert.deepEqual(
    entries.map((r) => [r.id, r.station, r.requires, r.costs]),
    [["share", true, "1 × Kit", "2 × Iron"]],
  );
  assert.equal(JSON.stringify(definitions), original);
  assert.deepEqual(calls, []);
  await beaver.craft({ station, actor }, entries[0].id);
  assert.deepEqual(calls, [["Actor.hero", "share"]]);
  assert.equal(beaver.experiments, undefined);
  const active = { status: "running", recipeUuid: entries[0].id, crafter: actor.uuid, checks: { log: [] } };
  game["beavers-crafting"].craftingsOf = () => ({ work: active });
  const rolled = [];
  game["beavers-crafting"].rollCheck = async (...args) => {
    rolled.push(args);
    return {
      crafting: {
        ...active,
        status: "failed",
        failure: { reason: "check" },
        checks: { log: [{ success: 0, fail: 1, margin: -3 }] },
        ledger: [
          { op: "take", state: "done", kind: "item", actor: actor.uuid, name: "Iron", qty: 2 },
          { op: "give", state: "open", kind: "item", actor: actor.uuid, name: "Shield", qty: 1 },
          { op: "take", state: "reverted", kind: "item", actor: actor.uuid, name: "Gem", qty: 1 },
          { op: "take", state: "done", kind: "item", actor: "another", name: "Hidden", qty: 1 },
        ],
      },
    };
  };
  const next = (await beaver.recipes({ station, actor }))[0].preview();
  assert.deepEqual(next.continuation, { id: "work", step: 0 });
  const failed = await beaver.craft({ actor }, entries[0].id, next.continuation);
  assert.deepEqual(failed, {
    status: "failure",
    checks: [{ success: 0, fail: 1, margin: -3 }],
    consumed: [{ name: "Iron", quantity: 2 }],
    produced: [],
  });
  active.checks.log.push({ success: 0, fail: 1 });
  assert.equal(await beaver.craft({ actor }, entries[0].id, next.continuation), false);
  assert.deepEqual(rolled, [[actor.uuid, "work"]]);
  assert.equal(calls.length, 1);
  game["beavers-crafting"].craftingsOf = () => ({ work: active, another: active });
  assert.equal((await beaver.recipes({ actor, station }))[0].preview().blocked, true);
  delete game["beavers-crafting"].craftingsOf;
  game.fabricate = {
    api: { getFabricateAppClass: () => ({ show() {} }) },
    listCraftingForActor: (options) => {
      assert.deepEqual(options, { rememberedActorId: "hero", componentSourceActorIds: ["hero"] });
      return {
        selectedActorId: "hero",
        summaries: [
          { id: "sword", systemId: "smithing" },
          { id: "secret", redaction: { redacted: true } },
        ],
      };
    },
    getCraftingSystemManager: () => ({
      getSystem: () => ({ recipeItemDefinitions: [{ id: "book", recipeIds: ["sword", "secret"] }] }),
    }),
  };
  const fabricate = catalog(["fabricate"])[0].connect();
  assert.deepEqual(
    fabricate.recipes({ station, actor }).map((r) => [r.id, r.station]),
    [["sword", true]],
  );
  station.items = [];
  assert.deepEqual(await beaver.recipes({ station, actor }), []);
  assert.equal(fabricate.recipes({ station, actor })[0].station, false);
  actor.items.push({
    uuid: "Actor.hero.Item.book",
    name: "Smithing manual",
    getFlag: (scope, key) => {
      if (scope !== "fabricate") return;
      if (key === "recipeItemUsage") return { timesUsed: 2 };
      if (key === "recipeItemDefinitionId") return "book";
    },
  });
  game.fabricate.getCraftingSystemManager = () => ({
    getSystem: () => ({
      components: [
        { id: "silver", name: "Silver", registeredItemUuid: "Item.Silver" },
        { id: "ore", name: "Ore", registeredItemUuid: "Item.A" },
        { id: "other", name: "Ore", registeredItemUuid: "Item.B" },
      ],
      recipeItemDefinitions: [
        {
          id: "book",
          recipeIds: ["sword", "secret"],
          caps: { item: { limitUses: true, maxUses: 3, whenSpent: "destroyed" }, learn: { consumeOnLearn: true } },
        },
      ],
    }),
  });
  const [visible] = fabricate.recipes({ station, actor });
  assert.deepEqual(visible.items, [
    {
      uuid: "Actor.hero.Item.book",
      name: "Smithing manual",
      book: true,
      remaining: 1,
      destroyedWhenSpent: true,
      consumedOnLearn: true,
    },
  ]);
  assert.equal(visible.personal, true);
  const fee = { name: "Gold", isCurrency: true, need: 5, have: 0, affordable: true, satisfied: true };
  const ingredients = [fee];
  game.fabricate.hydrateCraftingRecipe = () => ({
    id: "sword",
    modeToken: "simple",
    stepCount: 1,
    redaction: { redacted: false },
    browseStatus: "available",
    ingredientSets: [{ id: "forge", craftability: { canCraft: true, ingredientStates: ingredients } }],
  });
  game.fabricate.craftRecipe = () => assert.fail("A preview must never pay a fee");
  const paid = visible.preview();
  assert.deepEqual(paid.ingredients, []);
  assert.equal(paid.currencies[0].affordable, true);
  assert.equal(describeRecipe(visible, paid, false).status, "craftable");
  ingredients.push({ name: "Silver" }, { name: "Ore" }, { name: "Ore", componentId: "other" }, { name: "silver" });
  assert.deepEqual(
    visible.preview().ingredients.map((part) => part.itemUuid),
    ["Item.Silver", undefined, "Item.B", undefined],
  );
  ingredients.length = 1;
  fee.affordable = false;
  const unpaid = visible.preview();
  assert.equal(unpaid.start, undefined);
  assert.equal(describeRecipe(visible, unpaid, false).status, "funds");
  fee.issue = "No currency units are configured.";
  const unavailable = visible.preview();
  assert.equal(unavailable.currencies[0].unavailable, true);
  assert.equal(unavailable.start, undefined);
  assert.equal(describeRecipe(visible, unavailable, false).status, "blocked");
  actor.items = [
    { uuid: "personal", name: "share", getFlag: (scope) => (scope === "beavers-crafting" ? "Recipe" : undefined) },
  ];
  station.items = [{ ...actor.items[0], uuid: "share" }];
  definitions.personal = { ...definitions.share, consumeOnFail: true };
  const [both] = await beaver.recipes({ station, actor });
  assert.equal(both.station && both.personal, true);
  assert.equal(both.costsOnFailure, true);
  assert.equal(both.id, "personal");
  assert.equal(both.items, undefined);
  station.items[0]._stats = { compendiumSource: "A" };
  actor.items[0]._stats = { compendiumSource: "B" };
  assert.equal((await beaver.recipes({ station, actor })).length, 2);
});

test("disabling the directory restores Item Piles controls and leaves inventory transfers on", (t) => {
  const { values } = fixture(t);
  const dom = new JSDOM(
    '<div id="players-active"><div class="players-list"><button class="item-piles-player-list-trade-button"></button></div></div>',
  );
  globalThis.document = dom.window.document;
  t.after(() => {
    dom.window.close();
    delete globalThis.document;
  });
  const list = globalThis.document.querySelector(".players-list");
  values.set("enableTransfers", true);
  values.set("hideStandardTradeButton", true);
  for (const active of [true, false, true]) {
    values.set("enableTradeDirectory", active);
    updateTradeButton(null, globalThis.document);
    assert.equal(list.children.length, active ? 2 : 1);
    assert.equal(list.classList.contains(MODULE_ID + "-hide-native-trade"), active);
    assert.equal(values.get("enableTransfers"), true);
  }
  values.set("enableTransfers", false);
  assert.equal(directoryEnabled(), false);
});

test("pile preparation can be hidden without disabling the Closing Time actor checks", (t) => {
  const { actor, values, hooks } = fixture(t);
  const merchant = actor("merchant");
  pileBuilder.registerSettings();
  pileBuilder.activate();
  const controls = () => {
    const result = [];
    hooks.get("getHeaderControlsApplicationV2")[0]({ document: merchant }, result);
    return result;
  };
  assert.equal(controls().length, 1);
  values.set("enablePileBuilder", false);
  assert.equal(controls().length, 0);
  assert.equal(editableActor(merchant), true);
});

test("pending activity is always reported, bounded, and safe to export as a single log line", (t) => {
  const { values } = fixture(t);
  values.set("enableAuditLog", true);
  values.set("auditGM", true);
  values.set("auditBlocked", false);
  const input = {
    id: "0123456789ABCDEF",
    action: "DELETE_ITEM",
    userId: "wrong",
    source: "GM_VERIFIED",
    time: 200,
    item: '=1+1\n"test"',
    result: "blocked",
    secret: "x",
    quantity: Infinity,
  };
  const actor = { id: "a", name: "Alice" },
    user = { id: "u", name: "Player" };
  const row = eventData(input, actor, user, "PLAYER_REPORTED", 100);
  assert.equal(accepts(row), false);
  values.set("auditBlocked", true);
  assert.equal(accepts(row), true);
  assert.deepEqual(
    [row.userId, row.source, row.time, row.secret, row.quantity],
    ["u", "PLAYER_REPORTED", 100, undefined, null],
  );
  assert.equal(eventData({ ...input, action: ["DELETE_ITEM"] }, actor, user, "PLAYER_REPORTED"), undefined);
  const line = serialize([row], "log");
  assert.match(line, /^item-piles-qol\|\{.*\}$/);
  assert.match(serialize([row], "csv"), /"'=1\+1 ""test"""/);
  assert.equal(JSON.parse(serialize([row], "json"))[0].actor, "Alice");
});

test("a failed archive save preserves pending pages and retry after interrupted cleanup never duplicates entries", async (t) => {
  const { values, actor } = fixture(t);
  const gm = { isGM: true, id: "gm" },
    player = { id: "p", name: "Player" };
  const hero = actor("hero");
  const { game } = globalThis;
  const users = [player, gm];
  users.activeGM = gm;
  users.get = (id) => users.find((u) => u.id === id);
  Object.assign(game, { user: gm, users, journal: new Map() });
  values.set("enableAuditLog", true);
  values.set("auditDirectory", { archive: "private", actors: { hero: "pending" } });
  const page = (id, flags) => ({ id, getFlag: (scope, key) => scope === MODULE_ID && flags[key] });
  const id = "0000000000000001";
  const pending = [
    page(id, { pendingEvent: { id, userId: "p", actorId: hero.id, action: "UPDATE_ACTOR", source: "GM_VERIFIED" } }),
    page("unrelated", {}),
  ];
  pending.get = (id) => pending.find((p) => p.id === id);
  const book = {
    ...page("pending", { pendingActor: "hero" }),
    pages: pending,
    async deleteEmbeddedDocuments() {
      throw Error("interrupted");
    },
  };
  const archive = {
    ...page("private", { auditArchive: true }),
    testUserPermission: () => false,
    pages: [],
    createEmbeddedDocuments: async () => [],
  };
  game.journal.set("private", archive);
  game.journal.set("pending", book);
  await assert.rejects(drain(book, "hero"), /write refused/);
  assert.equal(pending.length, 2);
  archive.createEmbeddedDocuments = async (type, [data]) => {
    const stored = page("archive" + archive.pages.length, data.flags[MODULE_ID]);
    archive.pages.push(stored);
    return [stored];
  };
  await assert.rejects(drain(book, "hero"), /interrupted/);
  assert.equal(rows()[0].source, "PLAYER_REPORTED");
  book.deleteEmbeddedDocuments = async (type, ids) => {
    assert.deepEqual(ids, [id]);
    pending.shift();
  };
  await drain(book, "hero");
  assert.equal(rows().length, 1);
  assert.equal(pending[0].id, "unrelated");
  archive.testUserPermission = () => true;
  await assert.rejects(append([{ id, time: 1 }]), /shared with a player/);
  game.user = player;
  assert.deepEqual(rows(), []);
  await assert.rejects(append([]), /No active audit writer/);
});

function stationLogFixture(t) {
  const { actor, values } = fixture(t);
  values.set("enableAuditLog", false);
  const station = actor("composter-qol");
  station.uuid = "Actor.abcdefgh12345678";
  const { game } = globalThis;
  game.user.id = "gm";
  game.users = { activeGM: game.user, get: () => ({ id: "p" }) };
  const old = globalThis.foundry;
  globalThis.foundry = { utils: { fromUuidSync: (id) => (id === station.uuid ? station : null) } };
  t.after(() => {
    globalThis.foundry = old;
  });
  const flags = {};
  station.getFlag = (scope, key) => (scope === MODULE_ID ? flags[key] : { enabled: true, type: "composter-qol" });
  station.setFlag = async (scope, key, data) => {
    assert.equal(scope, MODULE_ID);
    flags[key] = data;
  };
  const row = {
    id: "0000000000000001",
    time: 1,
    source: "GM_VERIFIED",
    stationUuid: station.uuid,
    action: "COMPOST",
    item: "Rope",
    userId: "p",
  };
  return { flags, row };
}

test("station receipts default on, respect a GM opt-out and leave Item Piles flags alone", async (t) => {
  const { flags, row } = stationLogFixture(t);
  await logStation({ ...row, source: "PLAYER_REPORTED" });
  await logStation({ ...row, action: "ENCHANT" });
  assert.equal(flags.stationLog, undefined);
  await Promise.all([logStation(row), logStation(row)]);
  assert.equal(flags.stationLog.length, 1);
  assert.equal(flags.stationLog[0].item, "Rope");
  assert.equal(flags.stationLog[0].userId, undefined);
  const next = { ...row, id: "0000000000000002" };
  flags.stationLogging = false;
  await logStation(next);
  assert.equal(flags.stationLog.length, 1);
  flags.stationLogging = true;
  await logStation(next);
  assert.equal(flags.stationLog.length, 2);
});

test("a station keeps the latest 200 receipts and drops only the oldest on the 201st write", async (t) => {
  const { flags, row } = stationLogFixture(t);
  const receipt = (time) => ({ ...row, time, id: String(time).padStart(16, "0") });
  for (let time = 1; time <= 200; time++) await logStation(receipt(time));
  assert.equal(flags.stationLog.length, 200);
  assert.equal(flags.stationLog.at(-1).time, 1);
  await logStation(receipt(201));
  assert.deepEqual(
    flags.stationLog.map((entry) => entry.time),
    Array.from({ length: 200 }, (_, index) => 201 - index),
  );
});

test("the browser hands cached reports to a newly provisioned journal even before the GM can answer queries", async (t) => {
  const { values, host, hooks } = fixture(t);
  const { game } = globalThis;
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const dom = new JSDOM("", { url: "https://foundry.example/" });
  const storage = dom.window.localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    dom.window.close();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const flush = async () => {
    t.mock.timers.tick(250);
    await new Promise((resolve) => setImmediate(resolve));
  };
  let queries = 0;
  game.user = { id: "player", isGM: false, can: () => true };
  game.users = {
    activeGM: {
      id: "gm",
      query: () => {
        queries++;
      },
    },
  };
  game.world = { id: "world" };
  game.journal = new Map();
  values.set("enableAuditLog", true);
  values.set("auditDirectory", {});
  const row = { id: "abcdefgh12345678", actorId: "hero", userId: "player", time: 1, action: "UPDATE_ACTOR" };
  const key = MODULE_ID + ".pending.world.player." + row.id;
  storage.setItem(key, JSON.stringify(row));
  storage.setItem(key.replace(".world.", ".other."), JSON.stringify(row));
  auditLog.activate(host);
  await flush();
  assert.equal(queries, 0);
  assert.equal(storage.length, 2);
  const book = {
    isOwner: true,
    pages: new Map(),
    getFlag: (_scope, key) => (key === "pendingActor" ? "hero" : undefined),
    async createEmbeddedDocuments(_type, [data]) {
      this.pages.set(data._id, { getFlag: (scope, key) => data.flags[scope][key] });
    },
  };
  game.journal.set("book", book);
  values.set("auditDirectory", { actors: { hero: "book" } });
  hooks.get("createJournalEntry")[0](book);
  await flush();
  assert.equal(queries, 0);
  assert.deepEqual(book.pages.get(row.id).getFlag(MODULE_ID, "pendingEvent"), row);
  assert.equal(storage.getItem(key), null);
  assert.equal(storage.length, 1);
});

test("trade observation uses buyer and seller roles without changing native merchant logging", (t) => {
  const { actor, host, values, hooks } = fixture(t);
  const hero = actor("hero"),
    merchant = actor("merchant");
  const user = { id: "p" };
  host.API.isValidItemPile = (a) => a === merchant;
  host.hooks.ITEM = { TRADE: "trade" };
  const { game } = globalThis;
  game.users = { activeGM: game.user, get: () => user };
  const calls = [];
  observe(host, (...args) => calls.push(args));
  const trade = hooks.get("trade")[0];
  const prices = { buyerReceive: [{ name: "Rope", quantity: 2 }], basePriceString: "3 GP" };
  trade(merchant, hero, prices, user.id, "ignored");
  values.set("auditItemPiles", true);
  trade(merchant, hero, prices, user.id, "purchase");
  trade(hero, merchant, prices, user.id, "sale");
  assert.deepEqual(
    calls.map(([who, action, info, sender, source]) => [
      who.id,
      action,
      info.item,
      info.quantity,
      info.value,
      info.interaction,
      sender.id,
      source,
    ]),
    [
      ["hero", "BUY", "Rope", 2, "3 GP", "purchase", "p", "GM_OBSERVED"],
      ["hero", "SELL", "Rope", 2, "3 GP", "sale", "p", "GM_OBSERVED"],
    ],
  );
});
