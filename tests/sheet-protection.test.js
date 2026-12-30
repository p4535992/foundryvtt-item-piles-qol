import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { sheetProtection } from "../src/scripts/features/sheet-protection/index.js";
import { providerFor } from "../src/scripts/features/sheet-protection/integrations/registry.js";
import { blocksActor, blocksItem } from "../src/scripts/features/sheet-protection/rules.js";
import { inventoryBatch, reviewedInventory } from "../src/scripts/features/common/inventory-actions.js";

const runtime = (id, active = false) => ({ system: { id }, modules: new Map([["tidy5e-sheet", { active }]]) });
const dnd = providerFor(runtime("dnd5e"), "character");
const pf = providerFor(runtime("pf2e"), "character");
const tov = providerFor(runtime("black-flag"), "pc");
const rules = { abilities: true, skills: true, currency: true, level: true, xp: true, hp: true };

test("provider selection uses both the installed system and the registered sheet", () => {
  class CharacterActorSheet {}
  class Minified {}
  const classes = { "tidy5e-sheet.Character": { cls: Minified } };
  const registered = { "dnd5e.Tidy5eCharacterSheetQuadrone": { cls: Minified } };
  assert.equal(providerFor(runtime("dnd5e", true), "character", new Minified(), registered).id, "tidy5e-sheet");
  assert.equal(providerFor(runtime("dnd5e"), "character", new Minified(), registered), undefined);
  assert.equal(providerFor(runtime("dnd5e", true), "character", new CharacterActorSheet(), classes), dnd);
  assert.equal(providerFor(runtime("dnd5e", true), "character", new Minified(), classes).id, "tidy5e-sheet");
  assert.equal(providerFor(runtime("dnd5e", false), "character", new Minified(), classes), undefined);
  assert.equal(providerFor(runtime("pf2e", true), "character", new Minified(), classes), undefined);
  assert.equal(providerFor(runtime("dnd5e", true), "npc"), undefined);
  assert.equal(providerFor(runtime("other"), "character"), undefined);
  assert.equal(providerFor(runtime("black-flag"), "character"), undefined);
});

test("actor checks handle partial forms, flattened changes, deletions and disabled categories", () => {
  const actor = {
    _source: {
      system: { abilities: { str: { value: 10 } }, currency: { gp: 5 } },
      flags: { "item-piles-qol": { sheetLocked: true } },
    },
  };
  const blocked = (changes, opts = rules) => blocksActor(dnd, actor, changes, opts);
  assert.equal(blocked({ "system.abilities.str.value": 10, "system.attributes.hp.value": 11 }), false);
  assert.equal(blocked({ system: { abilities: { str: { value: 17 } } } }), true);
  assert.equal(blocked({ "system.abilities.-=str": null }), true);
  assert.equal(blocked({ system: { currency: { "-=gp": null } } }), true);
  assert.equal(blocked({ "system.currency.gp": 15 }, { ...rules, currency: false }), false);
  assert.equal(blocked({ "system.currency.gp": 15 }, null), false);
  assert.equal(blocked({ "flags.item-piles-qol.-=sheetLocked": null }, null), true);
  class ForcedDeletion {}
  assert.equal(blocked({ flags: { "item-piles-qol": { sheetLocked: new ForcedDeletion() } } }, null), true);
  assert.equal(blocked({ "system.abilities.str": new ForcedDeletion() }), true);
  assert.equal(blocked({ flags: { "item-piles-qol": { __$OPERATOR$__: "ForcedDeletion", value: null } } }, null), true);
  assert.equal(blocked({ flags: { "-=item-piles-qol": null } }, null), true);
  assert.equal(blocked({ "flags.item-piles-qol.sheetLocked": false }, null), true);
  assert.equal(blocked({ "flags.item-piles-qol.other": true }), false);
});

test("each system protects its own progression, skills, XP and maximum HP while current resources remain available", () => {
  for (const [provider, keys] of [
    [
      dnd,
      [
        "abilities.wis.value",
        "abilities.str.proficient",
        "skills.ath.value",
        "details.xp.value",
        "currency.gp",
        "attributes.hp.max",
      ],
    ],
    [
      pf,
      [
        "build.attributes.boosts.1",
        "skills.acrobatics.rank",
        "details.level.value",
        "details.xp.value",
        "attributes.hp.max",
      ],
    ],
    [
      tov,
      [
        "abilities.strength.base",
        "proficiencies.skills.arcana.proficiency.multiplier",
        "progression.levels.1.class",
        "progression.xp.value",
        "attributes.hp.override",
      ],
    ],
  ]) {
    for (const key of keys) assert.equal(blocksActor(provider, {}, { ["system." + key]: 5 }, rules), true, key);
    for (const key of [
      "attributes.hp.value",
      "attributes.hp.temp",
      "spells.spell1.value",
      "resources.primary.value",
      "attributes.luck.value",
    ])
      assert.equal(blocksActor(provider, {}, { ["system." + key]: 1 }, rules), false, key);
  }
});

test("only class progression and actual coins are restricted in embedded item updates", () => {
  const cls = { type: "class" };
  for (const patch of [undefined, { "system.levels": 2 }, { "system.advancement": [{}] }])
    assert.equal(blocksItem(dnd, cls, patch, rules), true);
  assert.equal(blocksItem(dnd, cls, { "system.hd.spent": 3 }, rules), false);
  for (const [provider, coin] of [
    [pf, { type: "treasure", system: { stackGroup: "coins" } }],
    [tov, { type: "currency" }],
  ]) {
    assert.equal(blocksItem(provider, coin, undefined, rules), true);
    assert.equal(blocksItem(provider, coin, { "system.quantity": 3 }, rules), true);
    assert.equal(blocksItem(provider, coin, { "system.quantity": 3 }, { ...rules, currency: false }), false);
    assert.equal(blocksItem(provider, { type: "treasure" }, { "system.quantity": 3 }, rules), false);
  }
  for (const patch of [undefined, { "system.quantity": 1 }, { "system.uses.spent": 1 }, { "system.equipped": true }])
    assert.equal(blocksItem(dnd, { type: "consumable" }, patch, rules), false);
});

test("GM controls, owner restrictions and live preference changes stay local to each character", async (t) => {
  const dom = new JSDOM(
    '<form><header class="window-header"><button type="button" data-action="close"></button></header><input name="system.currency.gp"><button class="mode-slider"></button><button data-action="roll"></button><input inert name="system.currency.sp"></form>',
  );
  t.after(() => dom.window.close());
  const { document } = dom.window;
  globalThis.document = document;
  globalThis.MutationObserver = dom.window.MutationObserver;
  const settings = new Map();
  const hooks = {};
  globalThis.Hooks = {
    on: (name, fn) => {
      hooks[name] = fn;
    },
  };
  globalThis.ui = { windows: {}, notifications: { warn: () => {} } };
  globalThis.CONFIG = { Actor: { sheetClasses: { character: {} } } };
  let locked;
  const actor = {
    id: "hero",
    documentName: "Actor",
    type: "character",
    isOwner: true,
    getFlag: () => locked,
    setFlag: (_module, _key, value) => {
      locked = value;
    },
  };
  class CharacterActorSheet {}
  const form = document.querySelector("form");
  const sheet = Object.assign(new CharacterActorSheet(), { element: form, document: actor });
  const apps = new Map([["sheet", sheet]]);
  globalThis.foundry = { applications: { instances: apps } };
  globalThis.game = {
    ...runtime("dnd5e"),
    actors: new Map([[actor.id, actor]]),
    user: { isGM: true },
    i18n: { localize: (k) => k },
    itempiles: { API: { isValidItemPile: (a) => a.pile } },
    settings: {
      register: (_module, k, opts) => settings.set(k, { ...opts, value: opts.default }),
      get: (_module, k) => settings.get(k).value,
    },
  };
  const set = (key, value) => {
    const entry = settings.get(key);
    entry.value = value;
    entry.onChange(value);
  };
  sheetProtection.registerSettings();
  sheetProtection.activate();
  const lock = () => form.querySelector("[data-qol-sheet-lock]");
  assert.equal(settings.get("enableSheetProtection").default, true);
  assert.equal(lock().getAttribute("aria-pressed"), "true");
  lock().click();
  assert.equal(locked, false);
  set("enableSheetProtection", true);
  assert.equal(lock().getAttribute("aria-pressed"), "false");
  lock().click();
  assert.equal(locked, true);
  const gold = { "system.currency.gp": 10 };
  assert.equal(hooks.preUpdateActor(actor, gold), undefined);
  globalThis.game.user.isGM = false;
  hooks.renderApplicationV2(sheet);
  hooks.renderApplicationV2(sheet);
  assert.equal(form.querySelectorAll("[data-qol-sheet-lock]").length, 1);
  assert.equal(lock().tagName, "SPAN");
  assert.equal(form.querySelector("[data-action=roll]").hasAttribute("inert"), false);
  assert.equal(form.querySelector(".mode-slider").hasAttribute("inert"), true);
  const late = document.createElement("input");
  late.name = "system.currency.pp";
  form.append(late);
  await Promise.resolve();
  assert.equal(late.hasAttribute("inert"), true);
  assert.equal(hooks.preUpdateActor(actor, gold), false);
  assert.equal(hooks.preUpdateActor({ ...actor, isToken: true, getFlag: () => false }, gold), false);
  assert.equal(hooks.preUpdateActor({ ...actor, id: "other", getFlag: () => false }, gold), undefined);
  assert.equal(hooks.preUpdateActor({ ...actor, pile: true }, gold), undefined);
  assert.equal(hooks.preUpdateActor({ ...actor, flags: { "beavers-party-stash": { stash: true } } }, gold), undefined);
  assert.equal(hooks.preUpdateItem({ type: "class", parent: actor }, { "system.levels": 2 }), false);
  const potion = {
    id: "potion",
    name: "Potion",
    uuid: "Actor.test.Item.potion",
    type: "consumable",
    parent: actor,
    system: { quantity: 2 },
    _source: { system: { quantity: 2 } },
  };
  actor.items = new Map([[potion.id, potion]]);
  assert.equal(hooks.preCreateItem(potion), false);
  assert.equal(hooks.preDeleteItem(potion), false);
  assert.equal(hooks.preUpdateActor(actor, { items: [] }), false);
  assert.equal(hooks.preUpdateItem(potion, { "system.quantity": 3 }), false);
  assert.equal(hooks.preUpdateItem(potion, { "system.quantity": 1 }), false);
  assert.equal(hooks.preUpdateItem(potion, { "system.price.value": 50 }), false);
  const product = { parent: actor, type: "loot", name: "Flask", system: { quantity: 1 } };
  await reviewedInventory(actor, [{ name: potion.name, uuid: potion.uuid }], [{ name: product.name }], async () => {
    assert.equal(hooks.preUpdateItem({ ...potion, uuid: "another" }, { "system.quantity": 1 }), false);
    assert.equal(hooks.preDeleteItem(potion), false);
    assert.equal(hooks.preUpdateItem(potion, { "system.quantity": 1 }), undefined);
    assert.equal(hooks.preUpdateItem(potion, { "system.quantity": 1 }), false);
    assert.equal(hooks.preCreateItem({ ...product, name: "Something else" }), false);
    assert.equal(hooks.preCreateItem(product), undefined);
    assert.equal(hooks.preCreateItem(product), false);
  });
  assert.equal(hooks.preCreateItem(product), false);
  globalThis.foundry.utils = { randomID: () => "move" };
  globalThis.foundry.documents = {
    async modifyBatch([op]) {
      assert.equal(hooks.preCreateItem(product, {}, op), undefined);
      assert.equal(hooks.preCreateItem(potion, {}, op), false);
      assert.equal(hooks.preDeleteItem(product, op), false);
      assert.equal(hooks.preCreateItem(product, {}, {}), false);
    },
  };
  await inventoryBatch([{ action: "create", documentName: "Item", parent: actor, data: [product] }]);
  assert.equal(hooks.preCreateItem(product, {}, { qolBatch: "move" }), false);
  assert.equal(hooks.preUpdateItem(potion, { "system.uses.spent": 1 }), undefined);
  const activity = { actor },
    spend = { item: [{ _id: potion.id, "system.quantity": 1 }] };
  hooks["dnd5e.activityConsumption"](activity, {}, {}, spend);
  assert.equal(hooks.preUpdateItem(potion, { "system.quantity": 1 }), undefined);
  assert.equal(hooks.preUpdateItem(potion, { "system.quantity": 1 }), false);
  hooks["dnd5e.postActivityConsumption"](activity, {}, {}, spend);
  hooks["dnd5e.activityConsumption"](activity, {}, {}, { delete: [potion.id] });
  assert.equal(hooks.preDeleteItem(potion), undefined);
  assert.equal(hooks.preDeleteItem(potion), false);
  const element = document.createElement("section");
  element.innerHTML = `<nav><button data-tab="sockets"></button></nav>
    <input name="name"><div data-dropzone="socket-slot"><button data-action="removeGemFromSlot"></button></div>`;
  const item = { parent: actor, documentName: "Item" };
  item.sheet = { element, document: item };
  apps.set("item", item.sheet);
  hooks.renderApplicationV2(item.sheet);
  assert.ok(element.hasAttribute("data-qol-item-preview"));
  const trigger = (selector, type = "click") =>
    element.querySelector(selector).dispatchEvent(new dom.window.Event(type, { bubbles: true, cancelable: true }));
  assert.ok(trigger("[data-tab]"));
  assert.equal(trigger("[data-action]"), false);
  assert.equal(trigger("[data-dropzone]", "drop"), false);
  assert.equal(element.querySelector("input").hasAttribute("inert"), true);
  const menu = () => {
    const options = [
      "DND5E.ItemView",
      "TIDY5E.CONTEXTMENU.Action.Edit",
      "DND5E.ContextMenuActionDelete",
      "DND5E.ContextMenuActionPrepare",
    ].map((label) => ({ label }));
    hooks["dnd5e.getItemContextOptions"](item, options);
    return options.map((option) => option.label);
  };
  assert.deepEqual(menu(), ["DND5E.ItemView", "DND5E.ContextMenuActionPrepare"]);
  set("sheetProtectionInventory", false);
  assert.equal(hooks.preCreateItem(potion), undefined);
  assert.equal(hooks.preDeleteItem(potion), undefined);
  assert.equal(menu().length, 4);
  assert.ok(trigger("[data-action]"));
  assert.equal(element.querySelector("input").hasAttribute("inert"), false);
  set("sheetProtectionInventory", true);
  assert.equal(hooks.dropActorSheetData(actor, sheet, { type: "Item", uuid: "Compendium.pack.test.Item.123" }), false);
  assert.equal(hooks.dropActorSheetData(actor, sheet, { type: "Item", uuid: "Actor.test.Item.123" }), undefined);
  set("sheetProtectionCurrency", false);
  assert.equal(hooks.preUpdateActor(actor, gold), undefined);
  assert.equal(late.hasAttribute("inert"), false);
  assert.equal(form.querySelector('[name="system.currency.sp"]').hasAttribute("inert"), true);
  set("enableSheetProtection", false);
  assert.equal(form.querySelectorAll("[data-qol-protected]").length, 0);
  assert.ok(trigger("[data-dropzone]", "drop"));
  assert.equal(lock(), null);
  assert.equal(locked, true);
  globalThis.game.user.isGM = true;
  set("enableSheetProtection", true);
  assert.ok(trigger("[data-action]"));
  assert.equal(menu().length, 4);
  lock().click();
  assert.equal(locked, false);
});
