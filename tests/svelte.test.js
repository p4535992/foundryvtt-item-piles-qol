import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { JSDOM } from "jsdom";
import { runBuild } from "../build/build.ts";
import { PROJECT_ROOT } from "../build/config.ts";
import { MODULE_ID, MODULE_PATH } from "../src/scripts/constants.ts";

test("the production bundle runs its Svelte interfaces in simulated Foundry windows", async (t) => {
  const parent = path.join(PROJECT_ROOT, ".test-tmp");
  await fs.mkdir(parent, { recursive: true });
  const outRoot = await fs.mkdtemp(path.join(parent, "svelte-"));
  t.after(() => fs.rm(outRoot, { recursive: true, force: true }));
  await runBuild({ outRoot });
  const output = path.join(outRoot, MODULE_ID);
  const translations = JSON.parse(await fs.readFile(path.join(output, "lang/en.json"), "utf8"));
  const italian = JSON.parse(await fs.readFile(path.join(output, "lang/it.json"), "utf8"));
  assert.deepEqual(Object.keys(translations), [MODULE_ID]);
  assert.deepEqual(Object.keys(italian), [MODULE_ID]);
  const keys = (value) =>
    typeof value === "string"
      ? [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
      : Object.fromEntries(Object.entries(value).map(([name, child]) => [name, keys(child)]));
  assert.deepEqual(keys(italian), keys(translations));

  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/game" });
  t.after(() => dom.window.close());
  const { document } = dom.window;
  function install(name, value) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
  for (const name of [
    "window",
    "document",
    "Element",
    "HTMLElement",
    "MutationObserver",
    "HTMLSelectElement",
    "HTMLInputElement",
    "HTMLFormElement",
    "Node",
    "Text",
    "Comment",
    "Event",
    "navigator",
    "customElements",
  ]) {
    install(name, dom.window[name]);
  }

  const liveWindows = new Map();
  class ApplicationV2 {
    constructor(options = {}) {
      this.id = options.id;
      this.options = options;
    }
    bringToFront() {}
    async render(options) {
      if (!this.content) this.content = document.body.appendChild(document.createElement("section"));
      this._replaceHTML(await this._renderHTML({}, options), this.content, options);
      if (this.id) liveWindows.set(this.id, this);
      return this;
    }
    _tearDown() {
      this.content.remove();
      liveWindows.delete(this.id);
      this.content = null;
    }
  }

  const handlers = new Map();
  function subscribe(hook, fn) {
    if (!handlers.has(hook)) handlers.set(hook, new Set());
    handlers.get(hook).add(fn);
    return fn;
  }
  const pileRenderers = [];
  const pileTypes = new Map();
  install("Item", class Item {});
  install("Actor", class Actor {});
  install("Hooks", {
    once: subscribe,
    on: (hook, fn) => {
      if (hook === "pile.render") return pileRenderers.push(fn);
      return subscribe(hook, fn);
    },
    off: (hook, fn) => {
      assert.ok(handlers.get(hook)?.delete(fn), hook);
      if (!handlers.get(hook).size) handlers.delete(hook);
    },
    callAll: (hook, ...args) => Promise.all(Array.from(handlers.get(hook) ?? [], (fn) => fn(...args))),
    call: (hook, ...args) => {
      for (const fn of handlers.get(hook) ?? []) if (fn(...args) === false) return false;
      return true;
    },
  });
  install("foundry", { applications: { api: { ApplicationV2, DialogV2: class {} } } });
  install("CONFIG", { queries: {} });
  const notices = [];
  install("ui", {
    notifications: {
      info: (message) => notices.push(message),
      warn: (message) => notices.push(message),
      error: (message) => notices.push(message),
    },
  });
  const record = {
    version: "14.0.0",
    bugs: "https://example.org/issues",
    socket: true,
    toObject: () => ({ socket: true }),
    toJSON: () => ({ socket: true }),
  };
  let debug = false;
  let changed;
  const writes = [];
  install("game", {
    modules: new Map([
      [MODULE_ID, record],
      ["item-piles", { active: true }],
    ]),
    socket: { on() {} },
    itempiles: {
      hooks: { PRE_RENDER_INTERFACE: "pile.render", PILE: { PRE_RIGHT_CLICK_ITEM: "pile.vaultMenu" } },
      API: {
        registerItemPileType: (type, label) => pileTypes.set(type, label),
        isValidItemPile() {
          return false;
        },
        transferItems() {},
      },
    },
    user: { isGM: true },
    users: Object.assign([], { activeGM: {} }),
    actors: [],
    i18n: {
      localize: (key) => key.split(".").reduce((object, part) => object[part], translations),
      format(key) {
        return this.localize(key);
      },
    },
    settings: {
      registerMenu() {},
      register(_id, key, options) {
        if (key === "debug") changed = options.onChange;
      },
      get: (_id, key) => {
        if (key === "debug") return debug;
        if (key === "closingTimeProvider") return "off";
        if (key === "excludedItemTypes") return "";
        return true;
      },
      async set(id, key, value) {
        writes.push([id, key, value]);
        await setImmediate();
        debug = value;
        changed(debug);
      },
    },
  });
  await import(pathToFileURL(path.join(output, "module.js")).href);
  for (const hook of ["init", "setup"]) await globalThis.Hooks.callAll(hook);
  assert.equal(record.api.ready, false);
  assert.equal(handlers.has("ready"), false);
  assert.equal(handlers.has("getSceneControlButtons"), true);
  assert.equal(handlers.has("dropActorSheetData"), false);
  await globalThis.Hooks.callAll("item-piles-ready");
  assert.equal(handlers.has("dropActorSheetData"), true);
  assert.equal(record.api.ready, true);
  // Closing Time runs first. The host stops dispatch at the first literal false.
  const renderPile = (actor) => (pileRenderers.some((handler) => handler(actor) === false) ? false : undefined);
  assert.deepEqual([...pileTypes.values()], ["Banker QoL", "Auctioneer QoL"]);
  for (const type of ["banker", "auctioneer", "vault"]) {
    assert.ok(pileRenderers.every((handler) => handler({ getFlag: () => ({ type }) }) === undefined));
  }
  const { game, foundry, Actor } = globalThis;
  async function openedWindow(key) {
    const deadline = Date.now() + 3000;
    while (!liveWindows.has(key) && !notices.length && Date.now() < deadline) await setImmediate();
    assert.deepEqual(notices, []);
    const app = liveWindows.get(key);
    assert.ok(app instanceof ApplicationV2, key);
    return app;
  }
  await t.test(
    "the teller opens in ApplicationV2 and cancels a vault purchase in DialogV2",
    { timeout: 5000 },
    async () => {
      game.user.character = { name: "Hero" };
      game.user.id = "player";
      game.user.name = "Player";
      install(
        "Roll",
        class {
          static replaceFormulaData() {
            return "0";
          }
          evaluateSync() {
            return { total: 0 };
          }
        },
      );
      const banker = {
        id: "bank",
        uuid: "Actor.bank",
        name: "Bank",
        getFlag: () => ({ type: "banker-qol", vaultCostFormula: "0" }),
      };
      assert.equal(renderPile(banker), false);
      const app = await openedWindow("bank-teller-qol-Actor-bank");
      const button = app.content.querySelector("button");
      assert.match(button.textContent, /Open first vault/);
      let prompted = false;
      foundry.applications.api.DialogV2.prompt = async ({ content, rejectClose, render, ok }) => {
        const form = foundryDialogForm(dom.window, content);
        render({}, { element: form });
        const input = form.querySelector("input");
        assert.equal(input.value, "Player's Vault");
        input.value = "";
        input.dispatchEvent(new dom.window.Event("input"));
        assert.equal(input.validity.valid, false);
        input.value = "Harbor Strongbox";
        input.dispatchEvent(new dom.window.Event("input"));
        assert.equal(ok.callback(), "Harbor Strongbox");
        form.remove();
        assert.equal(rejectClose, false);
        prompted = true;
        return null;
      };
      button.click();
      await setImmediate();
      assert.equal(prompted, true);
      assert.equal(button.disabled, false);
      app._tearDown({});
    },
  );
  await t.test("management and auction windows mount their own bodies and release hooks on close", async () => {
    foundry.abstract = { Document: Actor };
    foundry.utils = { deepClone: structuredClone, mergeObject: Object.assign, debounce: (fn) => fn };
    Object.assign(game.itempiles.API, {
      CURRENCIES: [],
      SECONDARY_CURRENCIES: [],
      ITEM_FILTERS: [],
      getItemCategories: () => [],
      getActorFlagData: (actor) => actor.getFlag("item-piles", "data"),
    });
    const actor = (type, id) =>
      Object.assign(new Actor(), {
        id,
        uuid: "Actor." + id,
        name: id,
        apps: {},
        getFlag: (scope) => (scope === "item-piles" ? { type, auctioneerClosed: true } : undefined),
      });
    game.user.character = null;
    const bank = actor("banker-qol", "Bank");
    const worldActorHooks = new Set(handlers.get("updateActor"));
    assert.equal(renderPile(bank), false);
    const management = await openedWindow("bank-management-qol-Actor-Bank");
    assert.match(management.content.textContent, /opened a total of 0 vaults/);
    assert.equal(handlers.has("createActor"), true);
    assert.equal(handlers.get("updateActor").size, worldActorHooks.size + 1);
    management._tearDown({});
    assert.equal(handlers.has("createActor"), false);
    assert.deepEqual(handlers.get("updateActor"), worldActorHooks);
    const house = actor("auctioneer-qol", "House");
    game.user.isGM = false;
    game.user.getFlag = () => undefined;
    assert.equal(renderPile(house), false);
    const auction = await openedWindow("auctioneer-qol-Actor-House");
    assert.match(auction.content.textContent, /auctioneer is closed/);
    assert.equal(handlers.has("updateUser"), true);
    auction._tearDown({});
    assert.equal(handlers.has("updateUser"), false);
    game.user.isGM = true;
    assert.equal(renderPile(house), false);
    const browse = await openedWindow("auctioneer-qol-Actor-House");
    const search = browse.content.querySelector('input[placeholder="Search..."]');
    assert.ok(search);
    const errors = [];
    const captureError = (event) => {
      errors.push(event.message);
      event.preventDefault();
    };
    dom.window.addEventListener("error", captureError);
    search.value = "Sword [";
    search.dispatchEvent(new dom.window.Event("input"));
    search.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter" }));
    await setImmediate();
    dom.window.removeEventListener("error", captureError);
    assert.deepEqual(errors, []);
    const bids = [...browse.content.querySelectorAll(".tab")].find((tab) => tab.textContent.trim() === "Bids");
    bids.click();
    await setImmediate();
    assert.ok(browse.content.querySelector(".bids"));
    const change = MODULE_ID + ".closingTimeChanged";
    const check = MODULE_ID + ".closingTimeCheck";
    const subscribed = handlers.get(change).size;
    const deny = globalThis.Hooks.on(check, (actor) => actor !== house);
    await globalThis.Hooks.callAll(change);
    await setImmediate();
    assert.match(browse.content.textContent, /auctioneer is closed/);
    assert.equal(browse.content.querySelector(".bids"), null);
    globalThis.Hooks.off(check, deny);
    await globalThis.Hooks.callAll(change);
    await setImmediate();
    assert.ok(browse.content.querySelector(".bids"));
    browse._tearDown({});
    assert.equal(handlers.get(change)?.size ?? 0, subscribed - 1);
    assert.equal(handlers.has("updateUser"), false);
  });
  await t.test("owned selection validates amounts and submits each direction once", async () => {
    await testTransfers(dom.window);
    const completed = translations[MODULE_ID].Transfer.Completed;
    assert.deepEqual(notices.splice(0), [completed, completed]);
  });
  await t.test("the GM can review live sources, switch piles and cancel a split", async () => {
    await testLoot(dom.window, install);
    assert.deepEqual(notices.splice(0), Array(2).fill(translations[MODULE_ID].SceneLoot.Completed));
  });
  const event = `${MODULE_ID}.debugChanged`;
  assert.equal(handlers.has(event), false);
  const panel = document.createElement("form");
  panel.innerHTML = `<div class="form-group"><input name="${MODULE_ID}.debug"></div>`;
  for (let i = 0; i < 2; i++) await globalThis.Hooks.callAll("renderSettingsConfig", {}, panel);
  assert.equal(panel.querySelectorAll("button").length, 1);
  panel.querySelector("button").click();
  const app = await record.api.openSettings();
  const button = app.content.querySelector("button");
  assert.equal(app.constructor.DEFAULT_OPTIONS.id, `${MODULE_ID}-settings`);
  assert.equal(app.content.querySelector("img").getAttribute("src"), `${MODULE_PATH}/assets/module-icon.svg`);
  assert.equal(app.content.querySelector("a").href, record.bugs);
  assert.equal(button.getAttribute("aria-pressed"), "false");
  assert.match(button.textContent, /Enable debug logging/);
  assert.equal(handlers.has(event), true);
  button.click();
  button.click();
  await Promise.resolve();
  assert.equal(button.disabled, true);
  await setImmediate();
  assert.deepEqual(writes, [[MODULE_ID, "debug", true]]);
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute("aria-pressed"), "true");
  assert.match(button.textContent, /Disable debug logging/);
  debug = false;
  changed(debug);
  await Promise.resolve();
  assert.equal(button.getAttribute("aria-pressed"), "false");

  const errors = t.mock.method(console, "error", () => {});
  const failedWrite = t.mock.method(globalThis.game.settings, "set", async () => {
    throw new Error("Write failed");
  });
  button.click();
  await setImmediate();
  assert.equal(errors.mock.callCount(), 1);
  assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Errors.Operation]);
  assert.match(errors.mock.calls[0].arguments[1], /Updating debug logging/);
  assert.equal(button.getAttribute("aria-pressed"), "false");
  assert.equal(button.disabled, false);
  failedWrite.mock.restore();
  errors.mock.restore();

  for (const bugs of [undefined, "invalid", "javascript:void(0)"]) {
    record.bugs = bugs;
    assert.equal(await record.api.open(), app);
    assert.equal(app.content.querySelector("button"), button);
    assert.equal(app.content.querySelector("a"), null);
  }
  const oldContent = app.content;
  app.content = document.body.appendChild(document.createElement("section"));
  await record.api.open();
  assert.equal(oldContent.childElementCount, 0);
  assert.equal(app.content.querySelectorAll("button").length, 1);
  app._tearDown({});
  assert.equal(handlers.has(event), false);
  debug = true;
  await record.api.open();
  assert.equal(app.content.querySelector("button").getAttribute("aria-pressed"), "true");
  app._tearDown({});
  assert.equal(handlers.has(event), false);
  assert.deepEqual(notices, []);
});

// Foundry 14 builds a new form from the supplied div's HTML before calling the render callback.
function foundryDialogForm(window, content) {
  const form = window.document.createElement("form");
  const body = window.document.createElement("div");
  body.className = "dialog-content";
  body.innerHTML = content.innerHTML;
  form.append(body);
  window.document.body.append(form);
  return form;
}

// Exercise the built components through the same header and toolbar actions Foundry calls.
function simulateDialog(window, interact) {
  let opened = 0;
  let failure;
  let lastContent;
  globalThis.foundry.applications.api.DialogV2.prompt = async (options) => {
    opened++;
    const form = foundryDialogForm(window, options.content);
    const submit = window.document.createElement("button");
    submit.dataset.action = "ok";
    form.append(submit);
    lastContent = options.content;
    try {
      assert.equal(options.modal, true);
      assert.equal(options.rejectClose, false);
      options.render({}, { element: form });
      const confirmed = await interact(form, submit);
      if (!confirmed) return null;
      assert.equal(submit.disabled, false);
      return options.ok.callback({}, submit);
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      form.remove();
    }
  };
  return () => {
    if (failure) throw failure;
    assert.equal(opened, 1);
    assert.equal(lastContent.childElementCount, 0, "Svelte unmounted the dialog content");
  };
}

async function change(input, value) {
  input.value = value;
  const event = input.tagName === "SELECT" ? "change" : "input";
  input.dispatchEvent(new globalThis.Event(event, { bubbles: true }));
  await setImmediate();
}

async function testTransfers(window) {
  const { game, foundry } = globalThis;
  const actor = (name) => ({ documentName: "Actor", uuid: "Actor." + name, name, isOwner: true, items: new Map() });
  const source = actor("Source");
  const target = actor("Amber");
  const alternate = actor("Coral");
  game.actors = [source, target, alternate];
  for (const [id, name] of [
    ["a", "Rope <b>safe</b>"],
    ["b", "Torch"],
  ]) {
    source.items.set(id, {
      id,
      uuid: source.uuid + ".Item." + id,
      name,
      documentName: "Item",
      parent: source,
      type: "equipment",
      count: 5,
      getFlag() {},
    });
  }
  foundry.utils = { fromUuidSync: (id) => game.actors.find((doc) => doc.uuid === id), hasProperty: () => true };
  const moved = [];
  Object.assign(game.itempiles.API, {
    isItemInvalid: () => false,
    ITEM_QUANTITY_ATTRIBUTE: "count",
    getItemQuantity: (item) => item.count,
    getActorItems: (owner) => [...owner.items.values()],
    transferItems: (...args) => {
      moved.push(args);
      return args[2];
    },
  });
  const controls = [];
  await globalThis.Hooks.callAll("getHeaderControlsApplicationV2", { document: source }, controls);
  const move = controls.find(({ action }) => action === MODULE_ID + "-MoveSelection").onClick;
  const verify = simulateDialog(window, async (form, submit) => {
    assert.equal(submit.disabled, true);
    assert.equal(form.querySelector("b"), null);
    assert.ok(form.textContent.includes("Rope <b>safe</b>"));
    const amount = form.querySelector('input[type="number"]');
    assert.equal(amount.disabled, true);
    form.querySelector('[name="item"]').click();
    await setImmediate();
    assert.equal(amount.disabled, false);
    await change(amount, "7");
    assert.equal(submit.disabled, true);
    await change(amount, "1.5");
    assert.equal(submit.disabled, true);
    await change(amount, "2");
    assert.equal(submit.disabled, false);
    await change(form.querySelector('input[type="search"]'), "TOR");
    assert.equal(form.querySelectorAll("tbody tr").length, 1);
    form.querySelector('[name="item"]').click();
    await change(form.querySelector("select"), alternate.uuid);
    assert.match(form.querySelector("output").textContent, /2 \/ 2/);
    return true;
  });
  await Promise.all([move(), move()]);
  verify();
  assert.deepEqual(moved, [
    [
      source,
      alternate,
      [
        { _id: "a", quantity: 2 },
        { _id: "b", quantity: 5 },
      ],
    ],
  ]);
  const cancelled = simulateDialog(window, async (form, submit) => {
    for (const checkbox of form.querySelectorAll('[name="item"]')) checkbox.click();
    const search = form.querySelector('input[type="search"]');
    await change(search, "absent");
    form.querySelector(".clear-selection").click();
    await setImmediate();
    assert.match(form.querySelector("output").textContent, /0 \/ 2/);
    assert.equal(submit.disabled, true);
    assert.equal(search.value, "absent");
    return false;
  });
  await move();
  cancelled();
  assert.equal(moved.length, 1);
  const parcel = { ...source.items.get("b"), uuid: alternate.uuid + ".Item.b", parent: alternate };
  alternate.items.set(parcel.id, parcel);
  source.items.clear();
  const reverse = simulateDialog(window, async (form, submit) => {
    await change(form.querySelector("select"), alternate.uuid);
    const right = form.querySelectorAll(".panels > section")[1];
    right.querySelector('[name="item"]').click();
    await setImmediate();
    await change(right.querySelector('[type="number"]'), "2");
    assert.equal(submit.disabled, false);
    await change(form.querySelector("select"), target.uuid);
    assert.equal(submit.disabled, true);
    await change(form.querySelector("select"), alternate.uuid);
    const fresh = form.querySelectorAll(".panels > section")[1];
    fresh.querySelector('[name="item"]').click();
    await setImmediate();
    await change(fresh.querySelector('[type="number"]'), "2");
    return true;
  });
  await move();
  reverse();
  assert.deepEqual(moved[1], [alternate, source, [{ _id: parcel.id, quantity: 2 }]]);
}

async function testLoot(window, install) {
  const { game } = globalThis;
  const token = (id, pile) => ({ document: { id, name: id, actor: { uuid: "Actor." + id, pile } } });
  const chest = token("Chest", true);
  const bag = token("Bag", true);
  const hero = token("Hero", false);
  const ally = token("Ally", false);
  const tokens = [chest, bag, hero, ally];
  const moved = [];
  install("canvas", {
    ready: true,
    tokens: { placeables: tokens, controlled: tokens },
    scene: { tokens: new Map(tokens.map(({ document }) => [document.id, document])) },
  });
  Object.assign(game.itempiles.API, {
    isItemPileLootable: (doc) => doc.actor.pile,
    getActorItems: () => [],
    getActorCurrencies: () => [],
    isValidItemPile: (doc) => doc.actor.pile,
    isItemPileEmpty: () => false,
    getActorFlagData: (actor) => ({
      splitAllEnabled: true,
      deleteWhenEmpty: actor === bag.document.actor,
      shareItemsEnabled: actor !== bag.document.actor,
    }),
    combineItemPiles: (...args) => {
      moved.push(args);
      return true;
    },
    splitItemPileContents: (...args) => {
      moved.push(args);
      return true;
    },
  });
  const controls = { tokens: { tools: {} } };
  await globalThis.Hooks.callAll("getSceneControlButtons", controls);
  const collect = controls.tokens.tools[MODULE_ID + "-Collect"].onChange;
  const split = controls.tokens.tools[MODULE_ID + "-Split"].onChange;
  const verifyCollect = simulateDialog(window, async (form) => {
    assert.match(form.textContent, /may remove/);
    assert.equal(form.querySelector("[data-source]").textContent.trim(), "Bag");
    form.querySelector('[data-pile="Actor.Bag"]').click();
    await setImmediate();
    assert.equal(form.querySelector("[data-source]").textContent.trim(), "Chest");
    return true;
  });
  await collect();
  verifyCollect();
  assert.deepEqual(moved, [[bag.document, [chest.document]]]);
  const verifySplit = simulateDialog(window, async (form) => {
    assert.equal(form.querySelectorAll('[data-recipient][aria-pressed="true"]').length, 2);
    assert.equal(form.querySelectorAll("p").length, 0);
    form.querySelector('[data-pile="Actor.Bag"]').click();
    await setImmediate();
    assert.match(form.textContent, /currencies only/);
    assert.match(form.textContent, /may remove/);
    return false;
  });
  await split();
  verifySplit();
  assert.equal(moved.length, 1);
  const subset = simulateDialog(window, async (form) => {
    form.querySelector('[data-recipient="Actor.Ally"]').click();
    form.querySelector('input[value="equal"]').click();
    await setImmediate();
    return true;
  });
  await split();
  subset();
  assert.deepEqual(moved[1], [chest.document, { targets: [hero.document] }]);
}
